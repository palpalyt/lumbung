// All of the shop's categories, for filters and the product form. Shops have a handful, so one page of 100 is enough.
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Category, Paginated } from '../../lib/types';

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: () => api<Paginated<Category>>('/categories', { query: { limit: 100 } }),
    select: (page) => page.data,
  });
}
