import { Injectable, NotFoundException } from '@nestjs/common';
import { TaskOwnerType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateTaskDto, UpdateTaskDto } from './tasks.dto';

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForCustomer(userId: string) {
    return this.prisma.task.findMany({
      where: {
        ownerType: TaskOwnerType.CUSTOMER,
        ownerId: userId,
      },
      orderBy: [{ starred: 'desc' }, { dueAt: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createForCustomer(userId: string, dto: CreateTaskDto) {
    return this.prisma.task.create({
      data: {
        userId,
        ownerType: TaskOwnerType.CUSTOMER,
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

  async updateForCustomer(userId: string, id: string, dto: UpdateTaskDto) {
    const existing = await this.prisma.task.findFirst({
      where: { id, ownerType: TaskOwnerType.CUSTOMER, ownerId: userId },
    });
    if (!existing) throw new NotFoundException('Task not found');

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

  async removeForCustomer(userId: string, id: string) {
    const existing = await this.prisma.task.findFirst({
      where: { id, ownerType: TaskOwnerType.CUSTOMER, ownerId: userId },
    });
    if (!existing) throw new NotFoundException('Task not found');

    await this.prisma.task.delete({ where: { id } });
    return { deleted: true, id };
  }

  async clearCompletedForCustomer(userId: string) {
    const result = await this.prisma.task.deleteMany({
      where: {
        ownerType: TaskOwnerType.CUSTOMER,
        ownerId: userId,
        completed: true,
      },
    });
    return { cleared: result.count };
  }
}

