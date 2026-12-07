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
Object.defineProperty(exports, "__esModule", { value: true });
exports.TasksService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../common/prisma/prisma.service");
let TasksService = class TasksService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async findAllForCustomer(userId) {
        return this.prisma.task.findMany({
            where: {
                ownerType: client_1.TaskOwnerType.CUSTOMER,
                ownerId: userId,
            },
            orderBy: [{ starred: 'desc' }, { dueAt: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
        });
    }
    async createForCustomer(userId, dto) {
        return this.prisma.task.create({
            data: {
                userId,
                ownerType: client_1.TaskOwnerType.CUSTOMER,
                ownerId: userId,
                title: dto.title.trim(),
                notes: dto.notes ?? null,
                listId: dto.listId ?? null,
                dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
                starred: dto.starred ?? false,
                repeat: dto.repeat ?? 'none',
                position: dto.position ?? 0,
                bookingId: dto.bookingId ?? null,
                source: dto.source ?? 'manual',
                autoKey: dto.autoKey ?? null,
            },
        });
    }
    async updateForCustomer(userId, id, dto) {
        const existing = await this.prisma.task.findFirst({
            where: { id, ownerType: client_1.TaskOwnerType.CUSTOMER, ownerId: userId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Task not found');
        return this.prisma.task.update({
            where: { id },
            data: {
                ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
                ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
                ...(dto.listId !== undefined ? { listId: dto.listId } : {}),
                ...(dto.dueAt !== undefined ? { dueAt: dto.dueAt ? new Date(dto.dueAt) : null } : {}),
                ...(dto.starred !== undefined ? { starred: dto.starred } : {}),
                ...(dto.completed !== undefined
                    ? {
                        completed: dto.completed,
                        completedAt: dto.completed ? new Date() : null,
                    }
                    : {}),
                ...(dto.repeat !== undefined ? { repeat: dto.repeat } : {}),
                ...(dto.position !== undefined ? { position: dto.position } : {}),
            },
        });
    }
    async removeForCustomer(userId, id) {
        const existing = await this.prisma.task.findFirst({
            where: { id, ownerType: client_1.TaskOwnerType.CUSTOMER, ownerId: userId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Task not found');
        await this.prisma.task.delete({ where: { id } });
        return { deleted: true, id };
    }
    async clearCompletedForCustomer(userId) {
        const result = await this.prisma.task.deleteMany({
            where: {
                ownerType: client_1.TaskOwnerType.CUSTOMER,
                ownerId: userId,
                completed: true,
            },
        });
        return { cleared: result.count };
    }
};
exports.TasksService = TasksService;
exports.TasksService = TasksService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], TasksService);
