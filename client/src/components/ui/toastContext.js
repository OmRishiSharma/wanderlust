import { createContext, useContext } from "react";

// Components work without a provider (tests); toasts are then dropped.
export const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);
