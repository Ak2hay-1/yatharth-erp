import Image from "next/image";

/** Opening of an inside page: words on a colour field, one product photo beside them. */
export function PageTop({
  title,
  children,
  image,
  imageAlt,
  tone = "crumb",
}: {
  title: string;
  children: React.ReactNode;
  image?: string;
  imageAlt?: string;
  tone?: "crumb" | "frost";
}) {
  return (
    <section className={tone === "frost" ? "bg-frost" : "bg-crumb"}>
      <div className={image ? "grid lg:grid-cols-2" : ""}>
        <div className={`${image ? "w-full px-[clamp(1rem,4vw,2rem)] lg:ml-auto lg:max-w-[39rem] lg:pr-14" : "wrap"} flex flex-col justify-center py-11 lg:py-20`}>
          <h1 className="title lg:text-[3.5rem]">{title}</h1>
          <div className="lede mt-4 max-w-2xl font-medium">{children}</div>
        </div>
        {image ? (
          <div className="relative min-h-[16rem] sm:min-h-[22rem] lg:min-h-[30rem]">
            <Image src={image} alt={imageAlt ?? ""} fill priority className="object-cover" sizes="(max-width: 1024px) 100vw, 50vw" />
          </div>
        ) : null}
      </div>
    </section>
  );
}
