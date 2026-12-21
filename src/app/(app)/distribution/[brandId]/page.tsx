import { BrandDetail } from "@/components/brand-section";

export default async function DistributedBrandPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  return <BrandDetail division="DISTRIBUTION" id={brandId} />;
}
