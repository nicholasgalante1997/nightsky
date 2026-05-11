import { memoize, pipeline } from '../../utils/pipeline';
import { SidebarNavView } from './View';

function SidebarNavComponent() {
  return <SidebarNavView />;
}

export const SidebarNav = pipeline(memoize)(SidebarNavComponent);
