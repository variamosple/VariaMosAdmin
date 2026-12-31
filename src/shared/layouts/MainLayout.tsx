import { useQueryClient } from "@tanstack/react-query";
import {
  DEFAULT_MAIN_CONTENT_ID,
  Footer,
  Header,
  MenuContextProvider,
} from "@variamosple/variamos-components";
import { type FC, type ReactNode, useCallback, useEffect, useRef } from "react";
import { requestMenuConfig } from "@/shared/api/ConfigRepository";
import { useCan } from "@/shared/hooks/useCan";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import {
  indexMenuLocations,
  prefetchRoute,
} from "@/shared/infrastructure/routePrefetch";

// Short hover/focus dwell before prefetching so sweeping across navbar items
// does not issue speculative requests.
const PREFETCH_DELAY_MS = 80;

export const MainLayout: FC<{ children?: ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const can = useCan();
  const headerContainerRef = useRef<HTMLDivElement>(null);
  const menuRoutesRef = useRef<Map<string, string>>(new Map());

  const loadMenuConfig = useCallback(async () => {
    const response = await requestMenuConfig();
    if (!response.errorCode && response.data) {
      menuRoutesRef.current = indexMenuLocations(response.data);
    }
    return response;
  }, []);

  useEffect(() => {
    const container = headerContainerRef.current;
    if (!container) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cancel = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    };

    const schedule = (event: Event) => {
      const target =
        event.target instanceof Element ? event.target.closest("button") : null;
      const label = target?.textContent?.trim();
      if (!label) return;
      const path = menuRoutesRef.current.get(label);
      if (!path) return;
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        prefetchRoute(queryClient, path, can);
      }, PREFETCH_DELAY_MS);
    };

    container.addEventListener("pointerover", schedule);
    container.addEventListener("pointerout", cancel);
    container.addEventListener("focusin", schedule);
    container.addEventListener("focusout", cancel);

    return () => {
      cancel();
      container.removeEventListener("pointerover", schedule);
      container.removeEventListener("pointerout", cancel);
      container.removeEventListener("focusin", schedule);
      container.removeEventListener("focusout", cancel);
    };
  }, [queryClient, can]);

  return (
    <>
      <div ref={headerContainerRef}>
        <MenuContextProvider requestMenu={loadMenuConfig}>
          <Header
            logoUrl={"./images/VariaMosLogo.webp"}
            logoAlt="VariaMos logo"
            signInUrl={AppConfig.LOGIN_URL}
            adminApiUrl={AppConfig.ADMIN_API_URL}
          />
        </MenuContextProvider>
      </div>

      {/* Focused by the skip link of the header */}
      <main id={DEFAULT_MAIN_CONTENT_ID} tabIndex={-1}>
        {children}
      </main>

      <Footer />
    </>
  );
};
