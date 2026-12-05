/**
 * Permite que una página del layout `auth` sobrescriba el encabezado
 * compartido (`AuthHeader`) sin duplicarlo dentro del card.
 */
export type AuthPageHeader = {
  icon: string
  title: string
  subtitle: string
};

export function useAuthPageHeader() {
  const header = useState<AuthPageHeader | null>("auth-page-header", () => null);

  const setHeader = (next: AuthPageHeader | null) => {
    header.value = next;
  };

  const clearHeader = () => {
    header.value = null;
  };

  return { header, setHeader, clearHeader };
}
