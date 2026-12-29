import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// "Top Flor de Prata (M)"; peça de tamanho único fica só com o nome
export const comTamanho = (nome: string, tamanho?: string) =>
  !tamanho || /^(único|unico|u)$/i.test(tamanho) ? nome : `${nome} (${tamanho})`;
