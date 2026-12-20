import Image from "next/image";

export default function BrandWordmark({ className, alt = "البلاغ" }: { className: string; alt?: string }) {
  return (
    <Image
      src="/branding/albaalaagh-wordmark.webp"
      width={384}
      height={309}
      alt={alt}
      className={`w-auto ${className}`}
      unoptimized
    />
  );
}
