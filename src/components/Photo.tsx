import type { ImgHTMLAttributes } from "react";

/**
 * A site photo: browsers that can read AVIF (about half the size) get /images/name.avif, others the .jpg. Each .jpg under
 * public/images has a matching .avif; make one with `sips -s format avif -s formatOptions 55 name.jpg --out name.avif`.
 * <picture> uses display: contents, so the <img> lays out as if it stood alone.
 */
export function Photo({ src, alt = "", ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  const avif = /^\/images\/.+\.jpg$/.test(src) ? src.replace(/\.jpg$/, ".avif") : null;
  return (
    <picture className="contents">
      {avif && <source type="image/avif" srcSet={avif} />}
      <img src={src} alt={alt} {...rest} />
    </picture>
  );
}
