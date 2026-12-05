import {
  Events,
  getBasePath,
  isAbsoluteUrl,
  RouterContext,
} from "@variamosple/variamos-components";
import {
  type FC,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
} from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

/** A scheme other than http(s): "javascript:", "data:", "vbscript:"... */
const OTHER_SCHEME = /^(?!https?:)[a-z][a-z\d+.-]*:/i;

export const RouterContextProvider: FC<{ children?: ReactNode }> = ({
  children,
}) => {
  const navigate = useNavigate();
  const params = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const pathname = useMemo(() => getBasePath(), []);

  const navigateTo = useCallback(
    (
      url: string,
      options?: {
        replace?: boolean;
        target?: "_blank" | "_self" | "_parent" | "_top";
      },
    ) => {
      const base = pathname.endsWith("/") ? pathname : `${pathname}/`;
      const fullBase = window.location.origin + base;
      // Only a web address leaves the application, whoever asked for it
      // (FRS-23). Since components 0.16, isAbsoluteUrl is true for http(s)
      // addresses only: "javascript://x%0a..." would otherwise become a
      // route of the hash router
      if (OTHER_SCHEME.test(url)) {
        console.warn("Navigation refused: not a web address");
        return;
      }
      if (isAbsoluteUrl(url) && !url.startsWith(fullBase)) {
        window.open(url, options?.target || "_self");
        return;
      }
      // An address of this application, in full or from its base path
      // ("/variamos_admin/#/my-account" from the menu), is a route of the
      // hash router: without its base, it was routed as "/variamos_admin/"
      let route = url;
      if (route.startsWith(fullBase)) {
        route = route.slice(fullBase.length);
      } else if (base !== "/" && route.startsWith(base)) {
        route = route.slice(base.length);
      }
      void navigate(route.replace(/^\/?#/, "") || "/", options);
    },
    [navigate, pathname],
  );

  useEffect(() => {
    const eventListener = (event: CustomEvent<string>) => {
      navigateTo(event.detail, {});
    };

    Events.subscribe<string>("variamosNavigate", eventListener);

    return () => Events.unsubscribe("variamosNavigate", eventListener);
  }, [navigateTo]);

  return (
    <RouterContext.Provider
      value={{
        params,
        queryParams: searchParams,
        pathname: location.pathname,
        navigate: navigateTo,
        basePath: pathname,
      }}
    >
      {children}
    </RouterContext.Provider>
  );
};
