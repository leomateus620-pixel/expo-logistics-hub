import { createContext } from 'react';

export const OrderDocumentsContext = createContext<((orderId: string) => void) | null>(null);
