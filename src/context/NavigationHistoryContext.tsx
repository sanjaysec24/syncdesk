import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from './AppContext';

interface NavigationHistoryContextValue {
  previousPath: string | null;
  hasInAppHistory: boolean;
}

const NavigationHistoryContext = createContext<NavigationHistoryContextValue>({
  previousPath: null,
  hasInAppHistory: false
});

export const NavigationHistoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const { isAuthenticated } = useApp();
  const stackRef = useRef<string[]>([]);
  const [previousPath, setPreviousPath] = useState<string | null>(null);
  const [hasInAppHistory, setHasInAppHistory] = useState(false);

  const currentFullPath = `${location.pathname}${location.search}`;

  useEffect(() => {
    if (!isAuthenticated) {
      stackRef.current = [];
      setPreviousPath(null);
      setHasInAppHistory(false);
      return;
    }

    const stack = stackRef.current;
    const last = stack[stack.length - 1];

    if (last !== currentFullPath) {
      // If user went back to the previous entry via browser back button, pop instead of creating a loop
      if (stack.length >= 2 && stack[stack.length - 2] === currentFullPath) {
        stack.pop();
      } else {
        stack.push(currentFullPath);
        if (stack.length > 50) {
          stack.shift();
        }
      }
    }

    const prev = stack.length >= 2 ? stack[stack.length - 2] : null;
    setPreviousPath(prev);
    setHasInAppHistory(stack.length >= 2);
  }, [currentFullPath, isAuthenticated]);

  return (
    <NavigationHistoryContext.Provider value={{ previousPath, hasInAppHistory }}>
      {children}
    </NavigationHistoryContext.Provider>
  );
};

export const useNavigationHistory = () => useContext(NavigationHistoryContext);
