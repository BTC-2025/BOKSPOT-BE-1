"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminActivityController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const public_decorator_1 = require("../../common/decorators/public.decorator");
const admin_activity_service_1 = require("./admin-activity.service");
const admin_auth_decorator_1 = require("./decorators/admin-auth.decorator");
const admin_auth_guard_1 = require("./guards/admin-auth.guard");
const admin_rbac_guards_1 = require("./guards/admin-rbac.guards");
let AdminActivityController = class AdminActivityController {
    constructor(activityService) {
        this.activityService = activityService;
    }
    async stats(datePreset, dateFrom, dateTo) {
        return this.activityService.getStats({ datePreset, dateFrom, dateTo });
    }
    async filters() {
        return this.activityService.getFilterOptions();
    }
    async exportCsv(actor, res, search, department, module, action, result, severity, role, adminId, ipAddress, datePreset, dateFrom, dateTo, quickFilter) {
        const csv = await this.activityService.exportCsv(actor, {
            search,
            department,
            module,
            action,
            result,
            severity,
            role,
            adminId,
            ipAddress,
            datePreset,
            dateFrom,
            dateTo,
            quickFilter,
        });
        const stamp = new Date().toISOString().slice(0, 10);
        res.setHeader('Content-Disposition', `attachment; filename="bokspot-activity-logs-${stamp}.csv"`);
        res.send(csv);
    }
    async list(search, department, module, action, result, severity, role, adminId, ipAddress, datePreset, dateFrom, dateTo, quickFilter, sortOrder, page, limit) {
        return this.activityService.listLogs({
            search,
            department,
            module,
            action,
            result,
            severity,
            role,
            adminId,
            ipAddress,
            datePreset,
            dateFrom,
            dateTo,
            quickFilter,
            sortOrder,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 25,
        });
    }
    async related(id) {
        return this.activityService.getRelatedLogs(id);
    }
    async findOne(id) {
        return this.activityService.getLogById(id);
    }
};
exports.AdminActivityController = AdminActivityController;
__decorate([
    (0, common_1.Get)('stats'),
    (0, swagger_1.ApiOperation)({ summary: 'Get Activity Logs KPI counts and previous-period comparison' }),
    __param(0, (0, common_1.Query)('datePreset')),
    __param(1, (0, common_1.Query)('dateFrom')),
    __param(2, (0, common_1.Query)('dateTo')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], AdminActivityController.prototype, "stats", null);
__decorate([
    (0, common_1.Get)('filters'),
    (0, swagger_1.ApiOperation)({ summary: 'Get filter options for Activity Logs' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminActivityController.prototype, "filters", null);
__decorate([
    (0, common_1.Get)('export'),
    (0, common_1.Header)('Content-Type', 'text/csv; charset=utf-8'),
    (0, swagger_1.ApiOperation)({ summary: 'Export filtered Activity Logs as formula-safe CSV' }),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Res)()),
    __param(2, (0, common_1.Query)('search')),
    __param(3, (0, common_1.Query)('department')),
    __param(4, (0, common_1.Query)('module')),
    __param(5, (0, common_1.Query)('action')),
    __param(6, (0, common_1.Query)('result')),
    __param(7, (0, common_1.Query)('severity')),
    __param(8, (0, common_1.Query)('role')),
    __param(9, (0, common_1.Query)('adminId')),
    __param(10, (0, common_1.Query)('ipAddress')),
    __param(11, (0, common_1.Query)('datePreset')),
    __param(12, (0, common_1.Query)('dateFrom')),
    __param(13, (0, common_1.Query)('dateTo')),
    __param(14, (0, common_1.Query)('quickFilter')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String, String, String, String, String, String, String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminActivityController.prototype, "exportCsv", null);
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'List Activity Logs with server-side filtering and pagination' }),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('department')),
    __param(2, (0, common_1.Query)('module')),
    __param(3, (0, common_1.Query)('action')),
    __param(4, (0, common_1.Query)('result')),
    __param(5, (0, common_1.Query)('severity')),
    __param(6, (0, common_1.Query)('role')),
    __param(7, (0, common_1.Query)('adminId')),
    __param(8, (0, common_1.Query)('ipAddress')),
    __param(9, (0, common_1.Query)('datePreset')),
    __param(10, (0, common_1.Query)('dateFrom')),
    __param(11, (0, common_1.Query)('dateTo')),
    __param(12, (0, common_1.Query)('quickFilter')),
    __param(13, (0, common_1.Query)('sortOrder')),
    __param(14, (0, common_1.Query)('page')),
    __param(15, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String, String, String, String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminActivityController.prototype, "list", null);
__decorate([
    (0, common_1.Get)(':id/related'),
    (0, swagger_1.ApiOperation)({ summary: 'Get recent related activity events for the same affected resource' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminActivityController.prototype, "related", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Get full activity event details and before/after changes' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminActivityController.prototype, "findOne", null);
exports.AdminActivityController = AdminActivityController = __decorate([
    (0, swagger_1.ApiTags)('admin-activity-logs'),
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminRolesGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminRoles)('SUPER_ADMIN'),
    (0, admin_auth_decorator_1.AdminPermissions)('admin.audit.read'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin/activity-logs'),
    __metadata("design:paramtypes", [admin_activity_service_1.AdminActivityService])
], AdminActivityController);
