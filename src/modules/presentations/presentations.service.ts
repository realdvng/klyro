import { ForbiddenError, NotFoundError } from '../../shared/errors.js';
import {
  PresentationsRepository,
  type PresentationDetail,
  type PresentationRow,
  type PresentationSummary,
} from './presentations.repository.js';
import type {
  CreatePresentationInput,
  ListPresentationsQuery,
  UpdatePresentationInput,
} from './presentations.schemas.js';

export class PresentationsService {
  constructor(private readonly repo: PresentationsRepository) {}

  async create(userId: string, input: CreatePresentationInput): Promise<PresentationRow> {
    return this.repo.create({
      ownerId: userId,
      title: input.title,
      description: input.description ?? null,
    });
  }

  async list(
    userId: string,
    query: ListPresentationsQuery,
  ): Promise<{
    presentations: PresentationSummary[];
    pagination: { limit: number; offset: number; total: number };
  }> {
    const { items, total } = await this.repo.listByOwner(userId, query.limit, query.offset);
    return {
      presentations: items,
      pagination: {
        limit: query.limit,
        offset: query.offset,
        total,
      },
    };
  }

  async getById(userId: string, presentationId: string): Promise<PresentationDetail> {
    const detail = await this.repo.findDetailById(presentationId);
    if (!detail) {
      throw new NotFoundError('Presentation not found.');
    }
    if (detail.owner_id !== userId) {
      throw new ForbiddenError('You do not have permission to view this presentation.');
    }
    return detail;
  }

  async update(
    userId: string,
    presentationId: string,
    input: UpdatePresentationInput,
  ): Promise<PresentationRow> {
    const existing = await this.repo.findHeaderById(presentationId);
    if (!existing) {
      throw new NotFoundError('Presentation not found.');
    }
    if (existing.owner_id !== userId) {
      throw new ForbiddenError('You do not have permission to modify this presentation.');
    }

    const updated = await this.repo.update(presentationId, input);
    if (!updated) {
      throw new NotFoundError('Presentation not found.');
    }
    return updated;
  }

  async delete(userId: string, presentationId: string): Promise<void> {
    const existing = await this.repo.findHeaderById(presentationId);
    if (!existing) {
      throw new NotFoundError('Presentation not found.');
    }
    if (existing.owner_id !== userId) {
      throw new ForbiddenError('You do not have permission to delete this presentation.');
    }
    await this.repo.delete(presentationId);
  }
}
