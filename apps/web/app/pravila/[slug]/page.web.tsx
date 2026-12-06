import { GAME_GUIDES } from "@/lib/seo";
export { generateMetadata, default } from "@/app/igre/[slug]/pravila/page";
export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(GAME_GUIDES).filter(slug => slug !== "remi").map(slug => ({slug})); }
