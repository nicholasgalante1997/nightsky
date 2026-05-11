import { memo, type ComponentType } from 'react';

type Enhancer<P extends object> = (c: ComponentType<P>) => ComponentType<P>;

export function pipeline<P extends object>(...enhancers: Array<Enhancer<P>>) {
  return (component: ComponentType<P>): ComponentType<P> =>
    enhancers.reduceRight((acc, fn) => fn(acc), component);
}

export const memoize = <P extends object>(c: ComponentType<P>): ComponentType<P> =>
  memo(c) as ComponentType<P>;
