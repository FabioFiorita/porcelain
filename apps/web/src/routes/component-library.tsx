import {
  createFileRoute,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router';

export const Route = createFileRoute('/component-library')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) redirect({ to: '/', replace: true, throw: true });
  },
  component: import.meta.env.DEV
    ? lazyRouteComponent(
        () => import('@/features/development-catalog/index'),
        'ComponentLibrary',
      )
    : () => null,
});
