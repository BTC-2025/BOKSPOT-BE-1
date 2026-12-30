"use strict";
// ============================================================
// Geolocation Service — PostGIS-based geospatial search
// ============================================================
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var GeolocationService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.GeolocationService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../common/prisma/prisma.service");
let GeolocationService = GeolocationService_1 = class GeolocationService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(GeolocationService_1.name);
    }
    /**
     * Find nearby merchants using Haversine formula
     * PostGIS would be more performant at scale, this works for initial setup
     */
    async findNearby(latitude, longitude, radiusKm = 25, limit = 20, offset = 0) {
        // Using raw SQL with Haversine formula for geo-distance
        const merchants = await this.prisma.$queryRaw `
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
        return merchants.map((m) => ({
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
    async getMerchantsInBounds(swLat, swLng, neLat, neLng, limit = 100) {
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
    async autocompletePlaces(input, city, lat, lng) {
        const q = String(input || '').trim();
        if (q.length < 2)
            return [];
        // Strip leading door/plot number (e.g., "22/a, ...", "P No 469, ...") and parenthetical notes
        const cleanedQ = q
            .replace(/^\s*(?:(?:p|plot|door|flat|h)\.?\s*no\.?\s*|no\.?\s*)?\d+[a-zA-Z0-9\/\-]*[\s,]+/i, '')
            .replace(/\s*\([^)]*\)\s*/g, ' ')
            .replace(/\s+/g, ' ')
            .trim() || q;
        const wordCount = cleanedQ.split(/[\s,]+/).filter(Boolean).length;
        const primaryQuery = wordCount <= 2 && city && !cleanedQ.toLowerCase().includes(city.toLowerCase())
            ? `${cleanedQ}, ${city}`
            : cleanedQ;
        const apiKey = process.env.OLA_MAPS_API_KEY;
        if (apiKey) {
            const tryOla = async (searchText, useBias = true) => {
                const params = new URLSearchParams({
                    input: searchText,
                    api_key: apiKey,
                });
                if (useBias && lat && lng)
                    params.set('location', `${lat},${lng}`);
                const res = await fetch(`https://api.olamaps.io/places/v1/autocomplete?${params.toString()}`);
                if (!res.ok)
                    return [];
                const data = await res.json();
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
                    return preds.slice(0, 6).map((p) => ({
                        placeId: p.place_id || p.reference || p.description,
                        mainText: p.structured_formatting?.main_text || p.description?.split(',')[0] || q,
                        secondaryText: p.structured_formatting?.secondary_text || p.description || '',
                        description: p.description || p.structured_formatting?.main_text || q,
                        lat: p.geometry?.location?.lat ?? null,
                        lng: p.geometry?.location?.lng ?? null,
                    }));
                }
            }
            catch (err) {
                this.logger.warn(`Ola Maps autocomplete fallback: ${err?.message || err}`);
            }
        }
        // Fallback 1: Photon OSM Autocomplete
        try {
            let photonRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(primaryQuery)}&limit=6`);
            let pData = photonRes.ok ? await photonRes.json() : null;
            let feats = Array.isArray(pData?.features) ? pData.features : [];
            if (feats.length === 0 && primaryQuery !== cleanedQ) {
                photonRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(cleanedQ)}&limit=6`);
                pData = photonRes.ok ? await photonRes.json() : null;
                feats = Array.isArray(pData?.features) ? pData.features : [];
            }
            if (feats.length > 0) {
                return feats.map((f, i) => {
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
        }
        catch (err) {
            this.logger.warn(`Photon fallback failed: ${err?.message || err}`);
        }
        // Fallback 2: OSM Nominatim (India)
        try {
            const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cleanedQ)}&countrycodes=in&format=json&addressdetails=1&limit=6`, { headers: { 'User-Agent': 'BOKSPOT-Cab-Platform/1.0' } });
            if (nomRes.ok) {
                const nomData = await nomRes.json();
                if (Array.isArray(nomData) && nomData.length > 0) {
                    return nomData.map((n, i) => {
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
        }
        catch (err) {
            this.logger.warn(`Nominatim fallback failed: ${err?.message || err}`);
        }
        return [];
    }
    /**
     * Reverse geocode GPS coordinates to local street address
     */
    async reverseGeocode(lat, lng) {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            return { address: '', lat, lng };
        }
        const apiKey = process.env.OLA_MAPS_API_KEY;
        if (apiKey) {
            try {
                const res = await fetch(`https://api.olamaps.io/places/v1/reverse-geocode?latlng=${lat},${lng}&api_key=${apiKey}`);
                if (res.ok) {
                    const data = await res.json();
                    const first = data?.results?.[0];
                    if (first?.formatted_address) {
                        return { address: first.formatted_address, lat, lng };
                    }
                }
            }
            catch (err) {
                this.logger.warn(`Ola reverse geocode fallback: ${err?.message || err}`);
            }
        }
        return { address: `${lat.toFixed(4)}, ${lng.toFixed(4)}`, lat, lng };
    }
    /**
     * Road distance & duration via Ola Maps Distance Matrix (with Haversine fallback)
     */
    async getRouteDistance(originLat, originLng, destLat, destLng) {
        if (![originLat, originLng, destLat, destLng].every(Number.isFinite)) {
            return { distanceKm: 10, durationMins: 22 };
        }
        const apiKey = process.env.OLA_MAPS_API_KEY;
        if (apiKey) {
            try {
                const url = `https://api.olamaps.io/routing/v1/distanceMatrix?origins=${originLat},${originLng}&destinations=${destLat},${destLng}&api_key=${apiKey}`;
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    const el = data?.rows?.[0]?.elements?.[0];
                    if (el && typeof el.distance === 'number') {
                        return {
                            distanceKm: Math.max(1, Math.round((el.distance / 1000) * 10) / 10),
                            durationMins: Math.max(5, Math.round((el.duration || 600) / 60)),
                        };
                    }
                }
            }
            catch (err) {
                this.logger.warn(`Ola distanceMatrix fallback: ${err?.message || err}`);
            }
        }
        const toRad = (v) => (v * Math.PI) / 180;
        const R = 6371;
        const dLat = toRad(destLat - originLat);
        const dLng = toRad(destLng - originLng);
        const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(originLat)) * Math.cos(toRad(destLat)) * Math.sin(dLng / 2) ** 2;
        const straightKm = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const roadKm = Math.max(1, Math.round(straightKm * 1.3 * 10) / 10);
        return { distanceKm: roadKm, durationMins: Math.max(5, Math.round(roadKm * 2.4)) };
    }
    decodePolyline(encoded) {
        const points = [];
        let index = 0;
        let lat = 0;
        let lng = 0;
        while (index < encoded.length) {
            let b;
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
    async getRouteDirections(originLat, originLng, destLat, destLng) {
        if (![originLat, originLng, destLat, destLng].every(Number.isFinite)) {
            return { distanceKm: 10, durationMins: 22, points: [] };
        }
        const apiKey = process.env.OLA_MAPS_API_KEY;
        if (apiKey) {
            try {
                const url = `https://api.olamaps.io/routing/v1/directions?origin=${originLat},${originLng}&destination=${destLat},${destLng}&api_key=${apiKey}`;
                const res = await fetch(url, { method: 'POST' });
                if (res.ok) {
                    const data = await res.json();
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
            }
            catch (err) {
                this.logger.warn(`Ola directions fallback: ${err?.message || err}`);
            }
        }
        const dist = await this.getRouteDistance(originLat, originLng, destLat, destLng);
        return {
            ...dist,
            points: [
                [originLat, originLng],
                [destLat, destLng],
            ],
        };
    }
};
exports.GeolocationService = GeolocationService;
exports.GeolocationService = GeolocationService = GeolocationService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], GeolocationService);
