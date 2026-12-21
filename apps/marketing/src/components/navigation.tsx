import type { ComponentProps, MouseEvent } from "react";
import {
  Link as RouterLink,
  NavLink as RouterNavLink,
  useLocation,
  useResolvedPath,
} from "react-router-dom";

function useCurrentDestination(props: ComponentProps<typeof RouterLink>) {
  const location = useLocation();
  const destination = useResolvedPath(props.to, { relative: props.relative });
  const current =
    destination.pathname === location.pathname &&
    destination.search === location.search &&
    destination.hash === location.hash;
  return {
    viewTransition:
      destination.pathname !== location.pathname &&
      (props.viewTransition ?? true),
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      if (
        current &&
        event.button === 0 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey &&
        (!props.target || props.target === "_self")
      ) {
        event.preventDefault();
        return;
      }
      props.onClick?.(event);
    },
  };
}

export function Link(props: ComponentProps<typeof RouterLink>) {
  const navigation = useCurrentDestination(props);
  return <RouterLink {...props} {...navigation} />;
}

export function NavLink(props: ComponentProps<typeof RouterNavLink>) {
  const navigation = useCurrentDestination({
    ...props,
    children: undefined,
    className: undefined,
    style: undefined,
  });
  return <RouterNavLink {...props} {...navigation} />;
}
// @forge:code
// id: navigate_commercial_pages
// name: Navigate Commercial Pages
// description: Wrap router links with current-destination behavior for site navigation.
// component: component:commercial_site
// verification:
//   required: []
// @forge:end
