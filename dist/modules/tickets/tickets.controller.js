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
exports.TicketsController = void 0;
const common_1 = require("@nestjs/common");
const tickets_service_1 = require("./tickets.service");
const public_decorator_1 = require("../../common/decorators/public.decorator");
const admin_auth_guard_1 = require("../admin/guards/admin-auth.guard");
const admin_rbac_guards_1 = require("../admin/guards/admin-rbac.guards");
const admin_auth_decorator_1 = require("../admin/decorators/admin-auth.decorator");
let TicketsController = class TicketsController {
    constructor(ticketsService) {
        this.ticketsService = ticketsService;
    }
    findAll(admin, category, city) {
        return this.ticketsService.findAll({ admin, category, city });
    }
    create(ticketData) {
        if (!ticketData.subject || !ticketData.message || !ticketData.targetType) {
            throw new common_1.HttpException('Missing required fields', common_1.HttpStatus.BAD_REQUEST);
        }
        return this.ticketsService.create(ticketData);
    }
    async updateStatus(id, status) {
        if (!status || !['OPEN', 'PENDING', 'RESOLVED'].includes(status.toUpperCase())) {
            throw new common_1.HttpException('Invalid status', common_1.HttpStatus.BAD_REQUEST);
        }
        const updated = await this.ticketsService.updateStatus(id, status.toUpperCase());
        if (!updated) {
            throw new common_1.HttpException('Ticket not found', common_1.HttpStatus.NOT_FOUND);
        }
        return updated;
    }
};
exports.TicketsController = TicketsController;
__decorate([
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminPermissionsGuard, admin_rbac_guards_1.AdminScopeGuard),
    (0, admin_auth_decorator_1.AdminPermissions)('tickets.read'),
    (0, admin_auth_decorator_1.AdminScopeCheck)({ categoryParam: 'category', cityParam: 'city' }),
    (0, common_1.Get)(),
    __param(0, (0, admin_auth_decorator_1.CurrentAdmin)()),
    __param(1, (0, common_1.Query)('category')),
    __param(2, (0, common_1.Query)('city')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], TicketsController.prototype, "findAll", null);
__decorate([
    (0, public_decorator_1.Public)(),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], TicketsController.prototype, "create", null);
__decorate([
    (0, public_decorator_1.Public)(),
    (0, common_1.UseGuards)(admin_auth_guard_1.AdminAuthGuard, admin_rbac_guards_1.AdminPermissionsGuard),
    (0, admin_auth_decorator_1.AdminPermissions)('tickets.update'),
    (0, common_1.Patch)(':id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], TicketsController.prototype, "updateStatus", null);
exports.TicketsController = TicketsController = __decorate([
    (0, common_1.Controller)('tickets'),
    __metadata("design:paramtypes", [tickets_service_1.TicketsService])
], TicketsController);
