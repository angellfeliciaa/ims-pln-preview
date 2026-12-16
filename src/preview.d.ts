declare module 'virtual:pln-preview' {}

interface Window {
  plnPreviewViews?: {
    icons: Record<'dashboard' | 'workspace' | 'search', string>;
    renderLogin: (props: import('./LoginScreen').LoginScreenProps) => void;
    renderWorkspace: (
      menu: import('./WorkspaceNavigation').NavigationProps,
      account: import('./WorkspaceNavigation').WorkspaceHeaderProps,
    ) => void;
  };
}
