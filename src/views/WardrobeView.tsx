import { WardrobePanel } from '../components/WardrobePanel';

interface WardrobeViewProps {
  userId?: string | null;
}

export function WardrobeView({ userId }: WardrobeViewProps) {
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-8 lg:py-16">
      <div className="border-b border-[#262421] pb-6">
        <p className="text-xs text-[#C7A683]">VASTRA Personal Archive</p>
        <h1 className="font-display mt-1 text-4xl font-normal text-[#F5F2EC]">My wardrobe</h1>
        <p className="mt-2 max-w-2xl text-sm text-[#A49E95]">
          Catalog garments you own with automatic type and color detection. Every photo requires explicit consent, lets you correct detected tags, and can be deleted whenever you choose.
        </p>
      </div>
      <div className="mt-8">
        <WardrobePanel userId={userId} />
      </div>
    </div>
  );
}
