import { useEffect, useState } from "react";
import { getSupabaseBrowser, isSupabaseConfigured } from "@/lib/supabase";
import type { Post } from "@/lib/types";

export type PostSummary = Pick<Post, "slug" | "title" | "excerpt" | "cover_image" | "published_at" | "updated_at">;

interface Result<T> {
  data: T;
  loading: boolean;
}

declare global {
  interface Window {
    __BLOG_POSTS__?: PostSummary[];
  }
}

// The published posts read at build time by scripts/prerender.mjs, so the prerendered /blog HTML links every post (crawlers see
// the list without running JS). The same list is written into the page as window.__BLOG_POSTS__ so hydration matches.
let prerenderPosts: PostSummary[] | undefined;
export function setPrerenderPosts(posts: PostSummary[] | undefined) {
  prerenderPosts = posts;
}
function seedPosts(): PostSummary[] | undefined {
  return typeof window === "undefined" ? prerenderPosts : window.__BLOG_POSTS__;
}

/** Published posts, newest first. Row level security guarantees only published rows are returned. */
export function usePublishedPosts(): Result<PostSummary[]> {
  const [state, setState] = useState<Result<PostSummary[]>>(() => {
    const seed = seedPosts();
    return seed ? { data: seed, loading: false } : { data: [], loading: isSupabaseConfigured };
  });
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    getSupabaseBrowser()
      .from("posts")
      .select("slug,title,excerpt,cover_image,published_at,updated_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .then(({ data }) => setState({ data: (data as PostSummary[] | null) ?? [], loading: false }));
  }, []);
  return state;
}

export function usePublishedPost(slug: string | undefined): Result<Post | null> {
  const [state, setState] = useState<Result<Post | null> & { slug?: string }>({ data: null, loading: true });
  useEffect(() => {
    if (!slug || !isSupabaseConfigured) return;
    let cancelled = false;
    getSupabaseBrowser()
      .from("posts")
      .select("*")
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setState({ data: (data as Post | null) ?? null, loading: false, slug });
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);
  // Treat a result for a different slug as still loading.
  const loading = state.loading || state.slug !== slug;
  return { data: loading ? null : state.data, loading: isSupabaseConfigured ? loading : false };
}
