export type PortalAccessState = 'group' | 'login' | 'setup' | 'allowed' | 'denied' | 'loading';

export interface PortalAccessPresentation {
  state: PortalAccessState;
  label: string;
  detail?: string;
  target?: string;
  /** Frente apenas listada: o cartão aparece, mas não abre. */
  viewOnly?: boolean;
}
