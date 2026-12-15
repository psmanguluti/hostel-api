export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface PageOptions {
  page?: number;
  limit?: number;
  sort?: Record<string, 1 | -1>;
}

/**
 * Port (interface) every aggregate repository extends. The domain and application layers depend
 * on this abstraction only; MongoDB lives in the infrastructure layer.
 */
export abstract class BaseRepository<T> {
  abstract findById(id: string): Promise<T | null>;
  abstract findOne(filter: Record<string, any>): Promise<T | null>;
  abstract find(filter: Record<string, any>, sort?: Record<string, 1 | -1>): Promise<T[]>;
  abstract create(data: Partial<T>): Promise<T>;
  abstract update(id: string, data: Partial<T>): Promise<T | null>;
  abstract delete(id: string): Promise<boolean>;
  abstract paginate(filter: Record<string, any>, options?: PageOptions): Promise<Page<T>>;
}
