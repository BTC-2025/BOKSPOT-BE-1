import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { GeolocationService } from './geolocation.service';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('geolocation')
@Controller('geo')
export class GeolocationController {
  constructor(private geoService: GeolocationService) {}

  @Get('nearby')
  @Public()
  @ApiOperation({ summary: 'Find nearby merchants' })
  @ApiQuery({ name: 'lat', required: true }) @ApiQuery({ name: 'lng', required: true })
  @ApiQuery({ name: 'radius', required: false }) @ApiQuery({ name: 'limit', required: false })
  async findNearby(
    @Query('lat') lat: number,
    @Query('lng') lng: number,
    @Query('radius') radius?: number,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.geoService.findNearby(lat, lng, radius, limit, offset);
  }

  @Get('bounds')
  @Public()
  @ApiOperation({ summary: 'Get merchants in map bounds' })
  async getMerchantsInBounds(
    @Query('swLat') swLat: number,
    @Query('swLng') swLng: number,
    @Query('neLat') neLat: number,
    @Query('neLng') neLng: number,
    @Query('limit') limit?: number,
  ) {
    return this.geoService.getMerchantsInBounds(swLat, swLng, neLat, neLng, limit);
  }

  @Get('autocomplete')
  @Public()
  @ApiOperation({ summary: 'Street & place autocomplete via Ola Maps' })
  async autocomplete(
    @Query('input') input: string,
    @Query('city') city?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    return this.geoService.autocompletePlaces(input, city, lat, lng);
  }

  @Get('reverse-geocode')
  @Public()
  @ApiOperation({ summary: 'Reverse geocode lat/lng to street address' })
  async reverseGeocode(
    @Query('lat') lat: number,
    @Query('lng') lng: number,
  ) {
    return this.geoService.reverseGeocode(Number(lat), Number(lng));
  }

  @Get('distance')
  @Public()
  @ApiOperation({ summary: 'Calculate road distance & ETA between two points' })
  async getRouteDistance(
    @Query('originLat') originLat: number,
    @Query('originLng') originLng: number,
    @Query('destLat') destLat: number,
    @Query('destLng') destLng: number,
  ) {
    return this.geoService.getRouteDistance(
      Number(originLat),
      Number(originLng),
      Number(destLat),
      Number(destLng),
    );
  }

  @Get('directions')
  @Public()
  @ApiOperation({ summary: 'Get road route polyline, distance & ETA via Ola Maps Directions' })
  async getRouteDirections(
    @Query('originLat') originLat: number,
    @Query('originLng') originLng: number,
    @Query('destLat') destLat: number,
    @Query('destLng') destLng: number,
  ) {
    return this.geoService.getRouteDirections(
      Number(originLat),
      Number(originLng),
      Number(destLat),
      Number(destLng),
    );
  }
}
