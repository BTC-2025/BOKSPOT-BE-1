// ============================================================
// Geolocation Service — PostGIS-based geospatial search
// ============================================================

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class GeolocationService {
  private readonly logger = new Logger(GeolocationService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Find nearby merchants using Haversine formula
   * PostGIS would be more performant at scale, this works for initial setup
   */
  async findNearby(
    latitude: number,
    longitude: number,
    radiusKm: number = 25,
    limit: number = 20,
    offset: number = 0,
  ) {
    // Using raw SQL with Haversine formula for geo-distance
    const merchants = await this.prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        slug: string;
        logo_url: string | null;
        cover_image_url: string | null;
        address: string;
        city: string;
        latitude: number;
        longitude: number;
        rating: number;
        review_count: number;
        distance_km: number;
      }>
    >`
      SELECT * FROM (
        SELECT
          id, name, slug, logo_url, cover_image_url,
          address, city, latitude, longitude,
          rating, review_count,
          (
            6371 * acos(
              cos(radians(${latitude})) *
              cos(radians(latitude)) *
              cos(radians(longitude) - radians(${longitude})) +
              sin(radians(${latitude})) *
              sin(radians(latitude))
            )
          ) AS distance_km
        FROM merchants
        WHERE is_active = true AND deleted_at IS NULL
      ) sub
      WHERE distance_km <= ${radiusKm}
      ORDER BY distance_km ASC
      LIMIT ${limit} OFFSET ${offset}
    `;

    return merchants.map((m: any) => ({
      ...m,
      distanceKm: Math.round(m.distance_km * 10) / 10,
      logoUrl: m.logo_url,
      coverImageUrl: m.cover_image_url,
      reviewCount: m.review_count,
    }));
  }

  /**
   * Get merchants for map pins in a bounding box
   */
  async getMerchantsInBounds(
    swLat: number,
    swLng: number,
    neLat: number,
    neLng: number,
    limit: number = 100,
  ) {
    return this.prisma.merchant.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        latitude: { gte: swLat, lte: neLat },
        longitude: { gte: swLng, lte: neLng },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        address: true,
        city: true,
        latitude: true,
        longitude: true,
        rating: true,
        reviewCount: true,
        _count: { select: { services: true } },
      },
      take: limit,
    });
  }

  /**
   * Place & local street autocomplete via Ola Maps (with Photon fallback)
   */
  async autocompletePlaces(
    input: string,
    city?: string,
    lat?: string,
    lng?: string,
  ) {
    const q = String(input || '').trim();
    if (q.length < 2) return [];

    // Strip leading door/plot number (e.g., "22/a, ...", "P No 469, ...") and parenthetical notes
    const cleanedQ =
      q
        .replace(/^\s*(?:(?:p|plot|door|flat|h)\.?\s*no\.?\s*|no\.?\s*)?\d+[a-zA-Z0-9\/\-]*[\s,]+/i, '')
        .replace(/\s*\([^)]*\)\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || q;
    const wordCount = cleanedQ.split(/[\s,]+/).filter(Boolean).length;
    const primaryQuery =
      wordCount <= 2 && city && !cleanedQ.toLowerCase().includes(city.toLowerCase())
        ? `${cleanedQ}, ${city}`
        : cleanedQ;
    const apiKey = process.env.OLA_MAPS_API_KEY;

    if (apiKey) {
      const tryOla = async (searchText: string, useBias: boolean = true) => {
        const params = new URLSearchParams({
          input: searchText,
          api_key: apiKey,
        });
        if (useBias && lat && lng) params.set('location', `${lat},${lng}`);
        const res = await fetch(`https://api.olamaps.io/places/v1/autocomplete?${params.toString()}`);
        if (!res.ok) return [];
        const data: any = await res.json();
        return Array.isArray(data?.predictions) ? data.predictions : [];
      };

      try {
        let preds = await tryOla(primaryQuery, true);
        if (preds.length === 0 && primaryQuery !== cleanedQ) {
          preds = await tryOla(cleanedQ, true);
        }
        if (preds.length === 0 && lat && lng) {
          preds = await tryOla(cleanedQ, false);
        }
        if (preds.length === 0 && q !== cleanedQ) {
          preds = await tryOla(q, false);
        }
        if (preds.length > 0) {
          return preds.slice(0, 6).map((p: any) => ({
            placeId: p.place_id || p.reference || p.description,
            mainText: p.structured_formatting?.main_text || p.description?.split(',')[0] || q,
            secondaryText: p.structured_formatting?.secondary_text || p.description || '',
            description: p.description || p.structured_formatting?.main_text || q,
            lat: p.geometry?.location?.lat ?? null,
            lng: p.geometry?.location?.lng ?? null,
          }));
        }
      } catch (err: any) {
        this.logger.warn(`Ola Maps autocomplete fallback: ${err?.message || err}`);
      }
    }

    // Fallback 1: Photon OSM Autocomplete
    try {
      let photonRes = await fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(primaryQuery)}&limit=6`
      );
      let pData: any = photonRes.ok ? await photonRes.json() : null;
      let feats = Array.isArray(pData?.features) ? pData.features : [];
      if (feats.length === 0 && primaryQuery !== cleanedQ) {
        photonRes = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanedQ)}&limit=6`
        );
        pData = photonRes.ok ? await photonRes.json() : null;
        feats = Array.isArray(pData?.features) ? pData.features : [];
      }
      if (feats.length > 0) {
        return feats.map((f: any, i: number) => {
          const props = f.properties || {};
          const coords = f.geometry?.coordinates || [];
          const mainText = props.name || props.street || props.district || q;
          const secondary = [props.street, props.district, props.city, props.state].filter(Boolean).join(', ');
          return {
            placeId: `photon-${props.osm_id || i}`,
            mainText,
            secondaryText: secondary || city || 'India',
            description: secondary ? `${mainText}, ${secondary}` : mainText,
            lat: typeof coords[1] === 'number' ? coords[1] : null,
            lng: typeof coords[0] === 'number' ? coords[0] : null,
          };
        });
      }
    } catch (err: any) {
      this.logger.warn(`Photon fallback failed: ${err?.message || err}`);
    }

    // Fallback 2: OSM Nominatim (India)
    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cleanedQ)}&countrycodes=in&format=json&addressdetails=1&limit=6`,
        { headers: { 'User-Agent': 'BOKSPOT-Cab-Platform/1.0' } }
      );
      if (nomRes.ok) {
        const nomData: any = await nomRes.json();
        if (Array.isArray(nomData) && nomData.length > 0) {
          return nomData.map((n: any, i: number) => {
            const parts = String(n.display_name || '').split(',').map((s) => s.trim());
            const mainText = parts[0] || q;
            const secondary = parts.slice(1, 5).join(', ');
            return {
              placeId: `nom-${n.place_id || i}`,
              mainText,
              secondaryText: secondary || 'India',
              description: n.display_name || mainText,
              lat: n.lat ? parseFloat(n.lat) : null,
              lng: n.lon ? parseFloat(n.lon) : null,
            };
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(`Nominatim fallback failed: ${err?.message || err}`);
    }

    return [];
  }

  /**
   * Reverse geocode GPS coordinates to local street address
   */
  async reverseGeocode(lat: number, lng: number) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { address: '', lat, lng };
    }
    const apiKey = process.env.OLA_MAPS_API_KEY;
    if (apiKey) {
      try {
        const res = await fetch(
          `https://api.olamaps.io/places/v1/reverse-geocode?latlng=${lat},${lng}&api_key=${apiKey}`
        );
        if (res.ok) {
          const data: any = await res.json();
          const first = data?.results?.[0];
          if (first?.formatted_address) {
            return { address: first.formatted_address, lat, lng };
          }
        }
      } catch (err: any) {
        this.logger.warn(`Ola reverse geocode fallback: ${err?.message || err}`);
      }
    }
    return { address: `${lat.toFixed(4)}, ${lng.toFixed(4)}`, lat, lng };
  }

  /**
   * Road distance & duration via Ola Maps Distance Matrix (with Haversine fallback)
   */
  async getRouteDistance(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number,
  ) {
    if (![originLat, originLng, destLat, destLng].every(Number.isFinite)) {
      return { distanceKm: 10, durationMins: 22 };
    }

    const apiKey = process.env.OLA_MAPS_API_KEY;
    if (apiKey) {
      try {
        const url = `https://api.olamaps.io/routing/v1/distanceMatrix?origins=${originLat},${originLng}&destinations=${destLat},${destLng}&api_key=${apiKey}`;
        const res = await fetch(url);
        if (res.ok) {
          const data: any = await res.json();
          const el = data?.rows?.[0]?.elements?.[0];
          if (el && typeof el.distance === 'number') {
            return {
              distanceKm: Math.max(1, Math.round((el.distance / 1000) * 10) / 10),
              durationMins: Math.max(5, Math.round((el.duration || 600) / 60)),
            };
          }
        }
      } catch (err: any) {
        this.logger.warn(`Ola distanceMatrix fallback: ${err?.message || err}`);
      }
    }

    const toRad = (v: number) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(destLat - originLat);
    const dLng = toRad(destLng - originLng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(originLat)) * Math.cos(toRad(destLat)) * Math.sin(dLng / 2) ** 2;
    const straightKm = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const roadKm = Math.max(1, Math.round(straightKm * 1.3 * 10) / 10);
    return { distanceKm: roadKm, durationMins: Math.max(5, Math.round(roadKm * 2.4)) };
  }

  private decodePolyline(encoded: string): [number, number][] {
    const points: [number, number][] = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    while (index < encoded.length) {
      let b: number;
      let shift = 0;
      let result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      lat += result & 1 ? ~(result >> 1) : result >> 1;

      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      lng += result & 1 ? ~(result >> 1) : result >> 1;

      points.push([lat / 1e5, lng / 1e5]);
    }
    return points;
  }

  /**
   * Road route polyline, distance & duration via Ola Maps Directions API
   */
  async getRouteDirections(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number,
  ) {
    if (![originLat, originLng, destLat, destLng].every(Number.isFinite)) {
      return { distanceKm: 10, durationMins: 22, points: [] as [number, number][] };
    }

    const apiKey = process.env.OLA_MAPS_API_KEY;
    if (apiKey) {
      try {
        const url = `https://api.olamaps.io/routing/v1/directions?origin=${originLat},${originLng}&destination=${destLat},${destLng}&api_key=${apiKey}`;
        const res = await fetch(url, { method: 'POST' });
        if (res.ok) {
          const data: any = await res.json();
          const route = data?.routes?.[0];
          const leg = route?.legs?.[0];
          const poly = route?.overview_polyline;
          if (route && leg) {
            return {
              distanceKm: Math.max(1, Math.round((Number(leg.distance || 0) / 1000) * 10) / 10),
              durationMins: Math.max(5, Math.round(Number(leg.duration || 600) / 60)),
              points: typeof poly === 'string' && poly ? this.decodePolyline(poly) : [[originLat, originLng], [destLat, destLng]],
            };
          }
        }
      } catch (err: any) {
        this.logger.warn(`Ola directions fallback: ${err?.message || err}`);
      }
    }

    const dist = await this.getRouteDistance(originLat, originLng, destLat, destLng);
    return {
      ...dist,
      points: [
        [originLat, originLng],
        [destLat, destLng],
      ] as [number, number][],
    };
  }
}
