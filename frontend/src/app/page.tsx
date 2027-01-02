import { Catalogue, type SearchParams } from '../components/Catalogue';

export default function HomePage({ searchParams }: { searchParams: SearchParams }) {
  return <Catalogue searchParams={searchParams} />;
}
