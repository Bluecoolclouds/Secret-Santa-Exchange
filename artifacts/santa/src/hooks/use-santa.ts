import { useQueryClient } from "@tanstack/react-query";
import {
  useGetSanta,
  useSaveProfile,
  useMakeOffer,
  useActOnOffer,
  getGetSantaQueryKey,
} from "@workspace/api-client-react";

export function useSanta() {
  return useGetSanta({
    query: { queryKey: getGetSantaQueryKey(), refetchInterval: 12000 },
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: getGetSantaQueryKey() });
}

export function useSantaSaveProfile() {
  const inv = useInvalidate();
  return useSaveProfile({ mutation: { onSuccess: inv } });
}

export function useSantaMakeOffer() {
  const inv = useInvalidate();
  return useMakeOffer({ mutation: { onSuccess: inv } });
}

export function useSantaAct() {
  const inv = useInvalidate();
  return useActOnOffer({ mutation: { onSuccess: inv } });
}

export function apiError(e: unknown): string {
  const anyE = e as { data?: { error?: string }; message?: string } | null;
  return anyE?.data?.error || anyE?.message || "Что-то пошло не так";
}

export function rub(n: number) {
  return new Intl.NumberFormat("ru-RU").format(n) + " \u20BD";
}

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
