export type CartLine = { productId: string; variantId: string; title: string; variant: string; price: number; quantity: number; image: string };
export type CartAction =
  | { type: "add"; line: CartLine }
  | { type: "remove"; productId: string; variantId: string }
  | { type: "setQuantity"; productId: string; variantId: string; quantity: number }
  | { type: "clear" };

export function cartReducer(state: CartLine[], action: CartAction): CartLine[] {
  if (action.type === "clear") return [];
  if (action.type === "remove") return state.filter((line) => line.productId !== action.productId || line.variantId !== action.variantId);
  if (action.type === "setQuantity") {
    if (action.quantity <= 0) return state.filter((line) => line.productId !== action.productId || line.variantId !== action.variantId);
    return state.map((line) => line.productId === action.productId && line.variantId === action.variantId ? { ...line, quantity: action.quantity } : line);
  }
  const index = state.findIndex((line) => line.productId === action.line.productId && line.variantId === action.line.variantId);
  if (index < 0) return [...state, action.line];
  return state.map((line, i) => i === index ? { ...line, quantity: line.quantity + action.line.quantity } : line);
}

export const cartSubtotal = (lines: CartLine[]) => lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
