export interface SearchResult {
  id: string;
  title: string;
  subtitle: string;
  type: 'borrower' | 'loan' | 'payment';
  metadata?: any;
}
