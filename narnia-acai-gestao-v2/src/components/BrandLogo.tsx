import Image from "next/image";
export function BrandLogo({compact=false}:{compact?:boolean}) {
  return <div className="flex items-center gap-3">
    <Image src="/brand/narnia-acai-icon.png" alt="Nárnia Açaí" width={compact?38:64} height={compact?38:64} className="rounded-full"/>
    {!compact && <div><div className="font-serif text-xl font-bold tracking-wide text-narnia-900">Nárnia Açaí</div><div className="text-xs uppercase tracking-[.22em] text-narnia-600">Gestão</div></div>}
  </div>;
}
