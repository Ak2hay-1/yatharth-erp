import { BrandDetail } from "@/components/brand-section";

export default async function PattyBrandPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  return <BrandDetail division="MANUFACTURING" id={brandId} />;
}
