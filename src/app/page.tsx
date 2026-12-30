"use client";

import {
  Archive, ArrowDownAZ, ArrowUpRight, BookOpen, Check, ChevronLeft, Clock3, Code2,
  Download, FileText, Folder, FolderHeart, FolderKanban, Globe2, Grid2X2, Hash,
  Heart, LayoutDashboard, List, Menu, Moon, MoreHorizontal, Plus, Search, Settings,
  Tag, Trash2, Upload, Video, X, Zap,
} from "lucide-react";
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

const TYPES = ["Website", "Script", "Step-by-Step Guide", "Note", "Article", "Video", "Course", "Book", "Document", "Tool", "GitHub Repository", "Code Snippet", "Command", "Project", "Image", "Other"];
const DEFAULT_CATEGORIES: string[] = [];

type Attachment = { name: string; dataUrl: string; size: number };
type Resource = {
  id: string;
  title: string;
  type: string;
  url: string;
  description: string;
  category: string;
  tags: string[];
  collectionId: string;
  status: string;
  notes: string;
  content: string;
  progress: number;
  favorite: boolean;
  archived: boolean;
  attachment?: Attachment;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string;
};
type Collection = { id: string; name: string; description: string; createdAt: string };
type Library = { resources: Resource[]; collections: Collection[]; categories: string[]; customTypes: string[]; theme: "dark" | "light" };

const emptyLibrary: Library = { resources: [], collections: [], categories: DEFAULT_CATEGORIES, customTypes: [], theme: "dark" };
const navMain = [["Dashboard", LayoutDashboard], ["All Resources", Folder], ["Recently Added", Clock3], ["Recently Opened", ArrowUpRight], ["Favourites", Heart], ["Collections", FolderHeart]] as const;
const navLibraries = [["Websites", Globe2], ["Scripts", Code2], ["Step-by-Step Guides", BookOpen], ["Notes", Hash], ["Articles", FileText], ["Videos", Video], ["Courses", BookOpen], ["Books", BookOpen], ["Documents", FileText], ["Tools", Zap], ["GitHub Repositories", Code2], ["Code Snippets", Code2], ["Commands", Code2], ["Projects", FolderKanban], ["Images", FileText], ["Other", MoreHorizontal]] as const;

function iconFor(type: string) {
  if (type === "Script" || type === "Code Snippet" || type === "Command" || type === "GitHub Repository") return Code2;
  if (type === "Video") return Video;
  if (["Book", "Course", "Step-by-Step Guide"].includes(type)) return BookOpen;
  if (type === "Document" || type === "Note" || type === "Article") return FileText;
  return Globe2;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function fromStorage(value: string | null): Library {
  if (!value) return emptyLibrary;
  const parsed: unknown = JSON.parse(value);
  if (!isRecord(parsed)) throw new Error("Saved library data is invalid.");
  const input = parsed;
  const rawResources = input.resources ?? [];
  const rawCollections = input.collections ?? [];
  const rawCategories = input.categories ?? [];
  const rawCustomTypes = input.customTypes ?? [];
  if (!Array.isArray(rawResources) || !Array.isArray(rawCollections) || !Array.isArray(rawCategories) || !Array.isArray(rawCustomTypes)) {
    throw new Error("Saved library data is invalid.");
  }
  const resources = rawResources.map((raw): Resource => {
    if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.title !== "string" || !raw.title.trim() || typeof raw.type !== "string") {
      throw new Error("A saved resource is missing its name, type, or id.");
    }
    if (raw.tags !== undefined && (!Array.isArray(raw.tags) || raw.tags.some((tag) => typeof tag !== "string"))) {
      throw new Error(`The tags saved for “${raw.title}” are invalid.`);
    }
    const rawAttachment = raw.attachment;
    let attachment: Attachment | undefined;
    if (rawAttachment !== undefined) {
      if (!isRecord(rawAttachment) || typeof rawAttachment.name !== "string" || typeof rawAttachment.dataUrl !== "string" || typeof rawAttachment.size !== "number") {
        throw new Error(`The attachment saved for “${raw.title}” is invalid.`);
      }
      attachment = { name: rawAttachment.name, dataUrl: rawAttachment.dataUrl, size: rawAttachment.size };
    }
    const optionalString = (key: string) => {
      const entry = raw[key];
      return typeof entry === "string" ? entry : "";
    };
    const dateOrNow = (key: string) => {
      const entry = raw[key];
      return typeof entry === "string" ? entry : new Date().toISOString();
    };
    return {
      id: raw.id, title: raw.title, type: raw.type, url: optionalString("url"),
      description: optionalString("description"), category: optionalString("category"),
      tags: Array.isArray(raw.tags) ? raw.tags.filter((tag): tag is string => typeof tag === "string") : [], collectionId: optionalString("collectionId"),
      status: optionalString("status") || "Saved", notes: optionalString("notes"), content: optionalString("content"),
      progress: typeof raw.progress === "number" ? Math.max(0, Math.min(100, raw.progress)) : 0,
      favorite: raw.favorite === true, archived: raw.archived === true, attachment,
      createdAt: dateOrNow("createdAt"), updatedAt: dateOrNow("updatedAt"), lastOpenedAt: optionalString("lastOpenedAt"),
    };
  });
  const collections = rawCollections.map((raw): Collection => {
    if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.name !== "string" || !raw.name.trim()) {
      throw new Error("A saved collection is missing its name or id.");
    }
    return {
      id: raw.id,
      name: raw.name,
      description: typeof raw.description === "string" ? raw.description : "",
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
    };
  });
  if (rawCategories.some((category) => typeof category !== "string") || rawCustomTypes.some((type) => typeof type !== "string")) {
    throw new Error("Saved categories or custom library names are invalid.");
  }
  return {
    resources,
    collections,
    categories: rawCategories.filter((category): category is string => typeof category === "string"),
    customTypes: rawCustomTypes.filter((type): type is string => typeof type === "string"),
    theme: input.theme === "light" ? "light" : "dark",
  };
}
function resourceFromRow(row: Record<string, unknown>): Resource {
  const optionalString = (key: string) => typeof row[key] === "string" ? row[key] as string : "";
  const rawAttachment = row.attachment;
  const attachment = isRecord(rawAttachment) && typeof rawAttachment.name === "string" && typeof rawAttachment.dataUrl === "string" && typeof rawAttachment.size === "number"
    ? { name: rawAttachment.name, dataUrl: rawAttachment.dataUrl, size: rawAttachment.size }
    : undefined;
  return {
    id: String(row.id), title: String(row.name ?? ""), type: String(row.type ?? "Other"),
    url: optionalString("url"), description: optionalString("description"), category: optionalString("category"),
    tags: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === "string") : [],
    collectionId: optionalString("collection_id"), status: optionalString("status") || "Saved",
    notes: optionalString("notes"), content: optionalString("content"),
    progress: typeof row.progress === "number" ? Math.max(0, Math.min(100, row.progress)) : 0,
    favorite: row.favorite === true, archived: row.archived === true, attachment,
    createdAt: optionalString("created_at") || new Date().toISOString(),
    updatedAt: optionalString("updated_at") || new Date().toISOString(),
    lastOpenedAt: optionalString("last_opened_at"),
  };
}
function collectionFromRow(row: Record<string, unknown>): Collection {
  return {
    id: String(row.id), name: String(row.name ?? ""),
    description: typeof row.description === "string" ? row.description : "",
    createdAt: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
  };
}
function resourceToRow(resource: Resource, userId: string) {
  return {
    id: resource.id, user_id: userId, name: resource.title, type: resource.type,
    url: resource.url, description: resource.description, category: resource.category,
    tags: resource.tags, collection_id: resource.collectionId || null, status: resource.status,
    notes: resource.notes, content: resource.content, progress: resource.progress,
    favorite: resource.favorite, archived: resource.archived, attachment: resource.attachment ?? null,
    created_at: resource.createdAt, updated_at: resource.updatedAt,
    last_opened_at: resource.lastOpenedAt || null,
  };
}
async function loadAccountLibrary(userId: string): Promise<Library> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const [resourcesResult, collectionsResult, settingsResult] = await Promise.all([
    supabase.from("resources").select("*").order("created_at", { ascending: false }),
    supabase.from("collections").select("*").order("created_at", { ascending: false }),
    supabase.from("user_settings").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  if (resourcesResult.error) throw resourcesResult.error;
  if (collectionsResult.error) throw collectionsResult.error;
  if (settingsResult.error) throw settingsResult.error;

  let settings = settingsResult.data;
  if (!settings) {
    const inserted = await supabase.from("user_settings").upsert({ user_id: userId }, { onConflict: "user_id" }).select("*").single();
    if (inserted.error) throw inserted.error;
    settings = inserted.data;
  }
  return {
    resources: (resourcesResult.data ?? []).map((row) => resourceFromRow(row as unknown as Record<string, unknown>)),
    collections: (collectionsResult.data ?? []).map((row) => collectionFromRow(row as unknown as Record<string, unknown>)),
    categories: Array.isArray(settings.categories) ? settings.categories.filter((value: unknown): value is string => typeof value === "string") : [],
    customTypes: Array.isArray(settings.custom_types) ? settings.custom_types.filter((value: unknown): value is string => typeof value === "string") : [],
    theme: settings.theme === "light" ? "light" : "dark",
  };
}
function toTypeName(label: string) {
  const names: Record<string, string> = { Websites: "Website", Scripts: "Script", "Step-by-Step Guides": "Step-by-Step Guide", Notes: "Note", Articles: "Article", Videos: "Video", Courses: "Course", Books: "Book", Documents: "Document", Tools: "Tool", "GitHub Repositories": "GitHub Repository", "Code Snippets": "Code Snippet", Commands: "Command", Projects: "Project", Images: "Image" };
  return names[label] ?? label;
}
function safeDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function Home() {
  const [library, setLibrary] = useState<Library>(emptyLibrary);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [authMode, setAuthMode] = useState<"sign-in" | "sign-up" | "reset" | "update-password">("sign-in");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [search, setSearch] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [activeNav, setActiveNav] = useState("Dashboard");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [selectedCollection, setSelectedCollection] = useState("");
  const [statusFilter, setStatusFilter] = useState("Any status");
  const [sortBy, setSortBy] = useState("Newest first");
  const [modalType, setModalType] = useState("");
  const [editingId, setEditingId] = useState("");
  const [detailId, setDetailId] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [formError, setFormError] = useState("");
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [attachment, setAttachment] = useState<Attachment | undefined>();
  const [showFilters, setShowFilters] = useState(false);

  const libraryRef = useRef(emptyLibrary);
  const persistedLibraryRef = useRef(emptyLibrary);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const writeSequenceRef = useRef(0);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    let active = true;
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(error.message);
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setAuthMode("update-password");
      setSession(nextSession);
      setAuthLoading(false);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setReady(false);
        setStorageError("");
        setLibrary(emptyLibrary);
        libraryRef.current = emptyLibrary;
        persistedLibraryRef.current = emptyLibrary;
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (authLoading) return;
    if (!session?.user.id || !supabase) return;

    let active = true;
    const load = async () => {
      const loaded = await loadAccountLibrary(session.user.id);
      if (!active) return;
      libraryRef.current = loaded;
      persistedLibraryRef.current = loaded;
      setLibrary(loaded);
      setTheme(loaded.theme);
      setReady(true);
    };
    load().catch((error: unknown) => {
      if (!active) return;
      setStorageError(error instanceof Error ? error.message : "Could not load your account data from Supabase.");
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [authLoading, session?.user.id]);

  useEffect(() => {
    const client = supabase;
    if (!session?.user.id || !client) return;
    let active = true;
    let refreshTimer: number | undefined;
    const refresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void writeQueueRef.current.then(async () => {
          const loaded = await loadAccountLibrary(session.user.id);
          if (!active) return;
          libraryRef.current = loaded;
          persistedLibraryRef.current = loaded;
          setLibrary(loaded);
          setTheme(loaded.theme);
          setStorageError("");
        }).catch((error: unknown) => {
          if (active) setStorageError(error instanceof Error ? `Could not sync account updates: ${error.message}` : "Could not sync account updates.");
        });
      }, 200);
    };
    const channel = client.channel(`resource-vault:${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "resources", filter: `user_id=eq.${session.user.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "collections", filter: `user_id=eq.${session.user.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_settings", filter: `user_id=eq.${session.user.id}` }, refresh)
      .subscribe((status, error) => {
        if (active && status === "CHANNEL_ERROR") {
          setStorageError(error?.message ?? "Live sync is unavailable; reload to fetch newer changes.");
        }
      });
    const handleFocus = () => refresh();
    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.clearTimeout(refreshTimer);
      window.removeEventListener("focus", handleFocus);
      void client.removeChannel(channel);
    };
  }, [session?.user.id]);

  const persistLibraryDiff = async (before: Library, after: Library, userId: string) => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const removedResourceIds = before.resources.filter((old) => !after.resources.some((item) => item.id === old.id)).map((item) => item.id);
    const changedResources = after.resources.filter((item) => {
      const old = before.resources.find((candidate) => candidate.id === item.id);
      return !old || JSON.stringify(old) !== JSON.stringify(item);
    });
    if (removedResourceIds.length) {
      const { error } = await supabase.from("resources").delete().eq("user_id", userId).in("id", removedResourceIds);
      if (error) throw error;
    }
    if (changedResources.length) {
      const { error } = await supabase.from("resources").upsert(changedResources.map((item) => resourceToRow(item, userId)), { onConflict: "id" });
      if (error) throw error;
    }

    const removedCollectionIds = before.collections.filter((old) => !after.collections.some((item) => item.id === old.id)).map((item) => item.id);
    const changedCollections = after.collections.filter((item) => {
      const old = before.collections.find((candidate) => candidate.id === item.id);
      return !old || JSON.stringify(old) !== JSON.stringify(item);
    });
    if (removedCollectionIds.length) {
      const { error } = await supabase.from("collections").delete().eq("user_id", userId).in("id", removedCollectionIds);
      if (error) throw error;
    }
    if (changedCollections.length) {
      const { error } = await supabase.from("collections").upsert(changedCollections.map((item) => ({
        id: item.id, user_id: userId, name: item.name, description: item.description,
        created_at: item.createdAt, updated_at: new Date().toISOString(),
      })), { onConflict: "id" });
      if (error) throw error;
    }

    if (before.theme !== after.theme || JSON.stringify(before.categories) !== JSON.stringify(after.categories) || JSON.stringify(before.customTypes) !== JSON.stringify(after.customTypes)) {
      const { error } = await supabase.from("user_settings").upsert({
        user_id: userId, theme: after.theme, categories: after.categories, custom_types: after.customTypes, updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (error) throw error;
    }
  };

  const changeLibrary = (update: (current: Library) => Library) => {
    if (!session?.user.id) {
      setStorageError("Sign in to save changes to your account.");
      return;
    }
    const next = update(libraryRef.current);
    const sequence = ++writeSequenceRef.current;
    libraryRef.current = next;
    setLibrary(next);
    const write = writeQueueRef.current.then(async () => {
      await persistLibraryDiff(persistedLibraryRef.current, next, session.user.id);
      persistedLibraryRef.current = next;
      if (sequence === writeSequenceRef.current) {
        setStorageError("");
        setToast("Changes saved to your account");
      }
    });
    writeQueueRef.current = write.catch(() => undefined);
    void write.catch((error: unknown) => {
      if (sequence !== writeSequenceRef.current) return;
      const message = error instanceof Error ? error.message : "Supabase could not save this change.";
      setStorageError(`Could not save your changes: ${message}`);
      setToast("Save failed; see the error message above");
    });
  };

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) {
      setAuthError("Supabase is not configured. Add the project URL and publishable key to .env.local.");
      return;
    }
    setAuthSubmitting(true);
    setAuthError("");
    setAuthMessage("");
    try {
      if (authMode === "sign-up") {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: { data: { display_name: authName.trim() }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) setAuthMessage("Account created. Check your email to confirm the address, then sign in.");
      } else if (authMode === "sign-in") {
        const { error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
        if (error) throw error;
      } else if (authMode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(authEmail.trim(), { redirectTo: window.location.origin });
        if (error) throw error;
        setAuthMessage("If an account exists for that email, a password reset link has been sent.");
      } else {
        if (authPassword.length < 8) throw new Error("Use a password with at least 8 characters.");
        const { error } = await supabase.auth.updateUser({ password: authPassword });
        if (error) throw error;
        setAuthMode("sign-in");
        setAuthPassword("");
        setAuthMessage("Password updated. Sign in with your new password.");
        await supabase.auth.signOut();
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Authentication failed. Try again.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      setStorageError(`Could not sign out: ${error.message}`);
      return;
    }
    setSettingsOpen(false);
    setToast("Signed out");
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("global-search")?.focus();
      }
      if (event.key === "Escape") {
        setModalType("");
        setDetailId("");
        setSettingsOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const resourceById = library.resources.find((resource) => resource.id === detailId);
  const allTags = [...new Set(library.resources.flatMap((resource) => resource.tags))].sort((a, b) => a.localeCompare(b));
  const filteredResources = useMemo(() => {
    const term = search.trim().toLowerCase();
    let list = library.resources.filter((item) => {
      if (activeNav === "Favourites" && !item.favorite) return false;
      if (activeNav === "Archive" && !item.archived) return false;
      if (activeNav !== "Archive" && item.archived) return false;
      if (activeNav === "Recently Opened" && !item.lastOpenedAt) return false;
      if ((navLibraries.some(([label]) => label === activeNav) || library.customTypes.includes(activeNav)) && item.type !== toTypeName(activeNav)) return false;
      if (selectedCategory && item.category !== selectedCategory) return false;
      if (selectedTag && !item.tags.includes(selectedTag)) return false;
      if (selectedCollection && item.collectionId !== selectedCollection) return false;
      if (statusFilter !== "Any status" && item.status !== statusFilter) return false;
      if (term && ![item.title, item.type, item.url, item.description, item.category, item.tags.join(" "), item.notes, item.content, item.status].join(" ").toLowerCase().includes(term)) return false;
      return true;
    });
    list = [...list];
    if (activeNav === "Recently Opened") list.sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
    else if (sortBy === "Oldest first") list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else if (sortBy === "Alphabetical") list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === "Recently updated") list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    else list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return list;
  }, [library.resources, library.customTypes, activeNav, selectedCategory, selectedTag, selectedCollection, statusFilter, search, sortBy]);

  const navigate = (label: string) => {
    setActiveNav(label);
    setSelectedCategory("");
    setSelectedTag("");
    setSelectedCollection("");
    setSearch("");
    setMobileOpen(false);
  };

  const openAdd = (type = "") => {
    setEditingId("");
    setModalType(type || "Website");
    setFormValues({ type: type || "Website", status: "Saved", category: selectedCategory });
    setAttachment(undefined);
    setFormError("");
  };

  const openEdit = (resource: Resource) => {
    setEditingId(resource.id);
    setModalType(resource.type);
    setAttachment(resource.attachment);
    setFormValues({
      title: resource.title, type: resource.type, url: resource.url, description: resource.description,
      category: resource.category, tags: resource.tags.join(", "), collectionId: resource.collectionId,
      status: resource.status, notes: resource.notes, content: resource.content, progress: String(resource.progress),
    });
    setFormError("");
    setDetailId("");
  };

  const setField = (key: string, value: string) => setFormValues((values) => ({ ...values, [key]: value }));

  const updateResource = (id: string, update: Partial<Resource>) => changeLibrary((previous) => ({
    ...previous,
    resources: previous.resources.map((item) => item.id === id ? { ...item, ...update, updatedAt: new Date().toISOString() } : item),
  }));

  const saveResource = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = (formValues.title ?? "").trim();
    if (!title) {
      setFormError("Add a resource name before saving.");
      return;
    }
    const now = new Date().toISOString();
    const previous = library.resources.find((item) => item.id === editingId);
    const resource: Resource = {
      id: previous?.id ?? crypto.randomUUID(),
      title,
      type: formValues.type || modalType,
      url: (formValues.url ?? "").trim(),
      description: (formValues.description ?? "").trim(),
      category: (formValues.category ?? "").trim(),
      tags: (formValues.tags ?? "").split(",").map((tag) => tag.trim()).filter(Boolean),
      collectionId: formValues.collectionId ?? "",
      status: formValues.status || "Saved",
      notes: (formValues.notes ?? "").trim(),
      content: (formValues.content ?? "").trim(),
      progress: Math.max(0, Math.min(100, Number(formValues.progress) || 0)),
      favorite: previous?.favorite ?? false,
      archived: previous?.archived ?? false,
      attachment,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      lastOpenedAt: previous?.lastOpenedAt ?? "",
    };
    changeLibrary((current) => ({
      ...current,
      resources: previous
        ? current.resources.map((item) => item.id === previous.id ? resource : item)
        : [resource, ...current.resources],
      categories: resource.category && !current.categories.includes(resource.category) ? [...current.categories, resource.category] : current.categories,
    }));
    setModalType("");
    setToast(previous ? "Saving resource changes…" : "Saving resource to your account…");
  };

  const openResource = (resource: Resource) => {
    updateResource(resource.id, { lastOpenedAt: new Date().toISOString() });
    setDetailId(resource.id);
  };

  const toggleFavorite = (resource: Resource) => {
    updateResource(resource.id, { favorite: !resource.favorite });
    setToast(resource.favorite ? "Removed from favourites" : "Added to favourites");
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setFormError("Attachments are limited to 1 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setAttachment({ name: file.name, dataUrl: reader.result, size: file.size });
    };
    reader.onerror = () => setFormError("The selected file could not be read.");
    reader.readAsDataURL(file);
  };

  const downloadBackup = () => {
    const file = new Blob([JSON.stringify(library, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `resource-vault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setToast("Backup downloaded");
  };

  const importBackup = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = fromStorage(String(reader.result));
        if (!Array.isArray(imported.resources) || imported.resources.some((item) => !item.id || !item.title || !item.type)) throw new Error("Backup must contain resources with a name, type, and id.");
        if (!window.confirm(`Replace your account's ${library.resources.length} resources with ${imported.resources.length} resources from this backup?`)) return;
        changeLibrary(() => imported);
        setTheme(imported.theme);
        setToast("Backup imported");
        setSettingsOpen(false);
      } catch (error) {
        setToast(error instanceof Error ? error.message : "Could not import this backup.");
      } finally {
        event.target.value = "";
      }
    };
    reader.onerror = () => setToast("Could not read the selected backup.");
    reader.readAsText(file);
  };

  const addCategory = () => {
    const name = window.prompt("New category name")?.trim();
    if (!name) return;
    if (library.categories.some((category) => category.toLowerCase() === name.toLowerCase())) {
      setToast("That category already exists");
      return;
    }
    changeLibrary((current) => ({ ...current, categories: [...current.categories, name] }));
    setToast("Category created");
  };

  const renameCategory = (category: string) => {
    const name = window.prompt("Category name", category)?.trim();
    if (!name || name === category) return;
    if (library.categories.some((item) => item.toLowerCase() === name.toLowerCase())) {
      setToast("That category already exists");
      return;
    }
    changeLibrary((current) => ({
      ...current,
      categories: current.categories.map((item) => item === category ? name : item),
      resources: current.resources.map((item) => item.category === category ? { ...item, category: name } : item),
    }));
    setToast("Category renamed");
  };

  const deleteCategory = (category: string) => {
    if (!window.confirm(`Delete category “${category}”? Its resources will be kept as uncategorized.`)) return;
    changeLibrary((current) => ({
      ...current,
      categories: current.categories.filter((item) => item !== category),
      resources: current.resources.map((item) => item.category === category ? { ...item, category: "" } : item),
    }));
    setToast("Category deleted; resources kept");
  };

  const addTag = () => {
    const name = window.prompt("New tag name")?.trim();
    if (!name) return;
    if (allTags.some((tag) => tag.toLowerCase() === name.toLowerCase())) {
      setToast("That tag already exists");
      return;
    }
    setEditingId("");
    setModalType("Website");
    setAttachment(undefined);
    setFormValues({ type: "Website", status: "Saved", tags: name, category: selectedCategory });
    setFormError("");
    setToast("Add a resource to save this tag");
  };

  const renameTag = (tag: string) => {
    const name = window.prompt("Tag name", tag)?.trim();
    if (!name || name === tag) return;
    if (allTags.some((item) => item.toLowerCase() === name.toLowerCase())) {
      setToast("That tag already exists");
      return;
    }
    changeLibrary((current) => ({
      ...current,
      resources: current.resources.map((item) => ({
        ...item,
        tags: item.tags.map((itemTag) => itemTag === tag ? name : itemTag),
      })),
    }));
    setToast("Tag renamed");
  };

  const deleteTag = (tag: string) => {
    if (!window.confirm(`Remove the “${tag}” tag from all resources?`)) return;
    changeLibrary((current) => ({
      ...current,
      resources: current.resources.map((item) => ({ ...item, tags: item.tags.filter((itemTag) => itemTag !== tag) })),
    }));
    setToast("Tag removed");
  };

  const addCollection = () => {
    const name = window.prompt("Collection name")?.trim();
    if (!name) return;
    const description = window.prompt("Collection description (optional)")?.trim() ?? "";
    const collection = { id: crypto.randomUUID(), name, description, createdAt: new Date().toISOString() };
    changeLibrary((current) => ({ ...current, collections: [...current.collections, collection] }));
    setToast("Collection created");
  };

  const createCustomType = () => {
    const name = window.prompt("Name for your custom resource library")?.trim();
    if (!name) return;
    changeLibrary((current) => ({ ...current, customTypes: current.customTypes.includes(name) ? current.customTypes : [...current.customTypes, name] }));
    setToast("Custom library created");
  };

  const removeResource = (resource: Resource) => {
    if (!window.confirm(`Delete “${resource.title}”? This cannot be undone.`)) return;
    changeLibrary((current) => ({ ...current, resources: current.resources.filter((item) => item.id !== resource.id) }));
    setDetailId("");
    setToast("Resource deleted");
  };

  const duplicateResource = (resource: Resource) => {
    const now = new Date().toISOString();
    const copy: Resource = {
      ...resource,
      id: crypto.randomUUID(),
      title: `${resource.title} (copy)`,
      favorite: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: "",
    };
    changeLibrary((current) => ({ ...current, resources: [copy, ...current.resources] }));
    setDetailId("");
    setToast("Resource duplicated");
  };

  const editCollection = (collection: Collection) => {
    const name = window.prompt("Collection name", collection.name)?.trim();
    if (!name) return;
    const description = window.prompt("Collection description", collection.description)?.trim() ?? collection.description;
    changeLibrary((current) => ({
      ...current,
      collections: current.collections.map((item) => item.id === collection.id ? { ...item, name, description } : item),
    }));
    setToast("Collection updated");
  };

  const clearLibrary = () => {
    const confirmation = window.prompt(`This permanently deletes all ${library.resources.length} resources, categories, tags, and collections saved to your account. Type DELETE to confirm.`);
    if (confirmation !== "DELETE") return;
    changeLibrary((current) => ({ ...emptyLibrary, theme: current.theme }));
    setDetailId("");
    setSettingsOpen(false);
    setToast("Account library cleared");
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setToast("Copied to clipboard");
    } catch {
      setToast("Clipboard access is unavailable");
    }
  };

  const pageTitle = selectedCategory || selectedTag || (selectedCollection ? library.collections.find((item) => item.id === selectedCollection)?.name : "") || activeNav;

  if (authLoading) {
    return <main className="auth-shell"><div className="auth-card"><div className="brand-mark"><FolderKanban size={20} /></div><h1>ResourceVault</h1><p>Connecting to your account…</p></div></main>;
  }

  if (!session || authMode === "update-password") {
    const isSignUp = authMode === "sign-up";
    const isReset = authMode === "reset";
    const isUpdatePassword = authMode === "update-password";
    return <main className="auth-shell">
      <form className="auth-card" onSubmit={submitAuth}>
        <div className="auth-brand"><div className="brand-mark"><FolderKanban size={20} /></div><span>ResourceVault</span></div>
        <p className="eyebrow">{isUpdatePassword ? "Account recovery" : "Private personal library"}</p>
        <h1>{isUpdatePassword ? "Choose a new password" : isReset ? "Reset your password" : isSignUp ? "Create your account" : "Welcome back"}</h1>
        <p className="auth-subtitle">{isUpdatePassword ? "Set a new password for your account." : isReset ? "We’ll email you a secure password reset link." : isSignUp ? "Your library will sync securely across your devices." : "Sign in to open your private resource library."}</p>
        {!supabase && <div className="form-error" role="alert">Supabase configuration is missing. Add your project URL and publishable key to <code>.env.local</code>, then restart the app.</div>}
        {!isUpdatePassword && <label className="form-field"><span>Email</span><input type="email" autoComplete="email" required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" /></label>}
        {isSignUp && <label className="form-field"><span>Name <em>Optional</em></span><input autoComplete="name" value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder="Your name" /></label>}
        {!isReset && <label className="form-field"><span>{isUpdatePassword ? "New password" : "Password"}</span><input type="password" autoComplete={isSignUp ? "new-password" : isUpdatePassword ? "new-password" : "current-password"} minLength={8} required value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="At least 8 characters" /></label>}
        {authError && <p className="form-error" role="alert">{authError}</p>}
        {authMessage && <p className="auth-success" role="status">{authMessage}</p>}
        <button className="add-button auth-submit" type="submit" disabled={!supabase || authSubmitting}>{authSubmitting ? "Please wait…" : isUpdatePassword ? "Update password" : isReset ? "Send reset link" : isSignUp ? "Create account" : "Sign in"}</button>
        {!isUpdatePassword && !isReset && <button className="auth-link" type="button" onClick={() => { setAuthMode("reset"); setAuthError(""); setAuthMessage(""); }}>Forgot password?</button>}
        {!isUpdatePassword && <div className="auth-switch">{isSignUp ? "Already have an account?" : "New to ResourceVault?"}<button type="button" onClick={() => { setAuthMode(isSignUp ? "sign-in" : "sign-up"); setAuthError(""); setAuthMessage(""); setAuthPassword(""); }}>{isSignUp ? "Sign in" : "Create account"}</button></div>}
        {isReset && <button className="auth-link" type="button" onClick={() => { setAuthMode("sign-in"); setAuthError(""); setAuthMessage(""); }}>Back to sign in</button>}
        <p className="auth-privacy">Your resources are private to your account. Supabase Row Level Security protects each user’s data.</p>
      </form>
    </main>;
  }

  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      {mobileOpen && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="brand-row"><div className="brand-mark"><FolderKanban size={19} /></div><span className="brand-name">ResourceVault</span><button className="icon-button sidebar-close" aria-label="Close sidebar" onClick={() => setMobileOpen(false)}><X size={18} /></button></div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <div className="nav-section">{navMain.map(([label, Icon]) => <button key={label} className={`nav-item ${activeNav === label ? "active" : ""}`} onClick={() => navigate(label)}><Icon size={18} /><span>{label}</span>{label === "Favourites" && <span className="nav-count">{library.resources.filter((item) => item.favorite && !item.archived).length}</span>}</button>)}</div>
          <div className="nav-section">
            <div className="section-label"><span>Resource Libraries</span><button aria-label="Add custom library" onClick={createCustomType}><Plus size={14} /></button></div>
            {navLibraries.map(([label, Icon]) => <button key={label} className={`nav-item ${activeNav === label ? "active" : ""}`} onClick={() => navigate(label)}><Icon size={17} /><span>{label}</span><span className="nav-count">{library.resources.filter((item) => item.type === toTypeName(label) && !item.archived).length}</span></button>)}
            {library.customTypes.map((label) => <button key={label} className={`nav-item ${activeNav === label ? "active" : ""}`} onClick={() => navigate(label)}><Folder size={17} /><span>{label}</span></button>)}
          </div>
          <div className="nav-section"><div className="section-label"><span>Organization</span></div>
            <button className={`nav-item ${activeNav === "Categories" ? "active" : ""}`} onClick={() => navigate("Categories")}><Folder size={17} /><span>Categories</span></button>
            <button className={`nav-item ${activeNav === "Tags" ? "active" : ""}`} onClick={() => navigate("Tags")}><Tag size={17} /><span>Tags</span></button>
            <button className={`nav-item ${activeNav === "Archive" ? "active" : ""}`} onClick={() => navigate("Archive")}><Archive size={17} /><span>Archive</span></button>
          </div>
        </nav>
        <div className="sidebar-footer"><button className={`nav-item ${settingsOpen ? "active" : ""}`} onClick={() => setSettingsOpen(true)}><Settings size={17} /><span>Settings & backup</span></button><button className="profile-row" onClick={() => setSettingsOpen(true)}><div className="avatar">{(session.user.user_metadata.display_name || session.user.email || "U").slice(0, 1).toUpperCase()}</div><div className="profile-copy"><strong>{session.user.user_metadata.display_name || "My account"}</strong><span>{session.user.email}</span></div><MoreHorizontal size={17} /></button></div>
      </aside>

      <main className="main-area">
        <header className="topbar"><div className="topbar-left"><button className="icon-button menu-button" aria-label="Open sidebar" onClick={() => setMobileOpen(true)}><Menu size={20} /></button><button className="icon-button collapse-button" aria-label="Collapse sidebar" onClick={() => setCollapsed((value) => !value)}>{collapsed ? <ChevronLeft size={18} className="flip" /> : <ChevronLeft size={18} />}</button><div className="search-box"><Search size={17} /><input id="global-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your resources..." /><kbd>Ctrl K</kbd>{search && <button className="clear-search" aria-label="Clear search" onClick={() => setSearch("")}><X size={14} /></button>}</div></div>
          <div className="topbar-actions"><button className="icon-button" aria-label="Toggle theme" title="Toggle light/dark theme" onClick={() => { const next = theme === "dark" ? "light" : "dark"; setTheme(next); changeLibrary((current) => ({ ...current, theme: next })); }}><Moon size={18} /></button><button className="add-button" onClick={() => openAdd()}><Plus size={17} /><span>Add Resource</span></button></div>
        </header>

        <div className="content">
          {storageError && <div className="storage-warning" role="alert">{storageError}</div>}
          {!ready ? <div className="loading-state">Loading your saved library…</div> : <>
            <div className="page-heading"><div><p className="eyebrow">Synced to your account</p><h1>{pageTitle}</h1><p className="heading-subtitle">{activeNav === "Dashboard" ? "Your personal library, ready whenever you are." : `${filteredResources.length} saved ${filteredResources.length === 1 ? "resource" : "resources"}`}</p></div>
              <div className="heading-actions"><select className="toolbar-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">{["Any status", "Saved", "To Explore", "In Progress", "Completed", "Reference"].map((status) => <option key={status}>{status}</option>)}</select><div className="view-toggle"><button className={view === "grid" ? "active" : ""} aria-label="Grid view" onClick={() => setView("grid")}><Grid2X2 size={16} /></button><button className={view === "list" ? "active" : ""} aria-label="List view" onClick={() => setView("list")}><List size={17} /></button></div></div>
            </div>

            {activeNav === "Dashboard" && <section className="stats-grid">
              <div className="stat-card"><div className="stat-icon purple"><Folder size={20} /></div><div><span>Total resources</span><strong>{library.resources.filter((item) => !item.archived).length}</strong><small>Saved to your account</small></div></div>
              <div className="stat-card"><div className="stat-icon blue"><FolderKanban size={20} /></div><div><span>Categories</span><strong>{library.categories.length}</strong><small>Your own organization</small></div></div>
              <div className="stat-card"><div className="stat-icon green"><FolderHeart size={20} /></div><div><span>Collections</span><strong>{library.collections.length}</strong><small>Mixed resource groups</small></div></div>
              <div className="stat-card"><div className="stat-icon amber"><Heart size={20} /></div><div><span>Favourites</span><strong>{library.resources.filter((item) => item.favorite && !item.archived).length}</strong><small>Easy to find again</small></div></div>
            </section>}

            {activeNav === "Dashboard" && <section className="quick-actions" aria-label="Quick actions">{[["Save Website", "Website", Globe2, "#8b5cf6"], ["Save Script", "Script", Code2, "#3b82f6"], ["Create Note", "Note", Hash, "#10b981"], ["Create Guide", "Step-by-Step Guide", BookOpen, "#f59e0b"], ["Upload Document", "Document", Upload, "#ef4444"]].map(([label, type, Icon, color]) => <button key={label as string} onClick={() => openAdd(type as string)}><span className="quick-icon" style={{ color: color as string, background: `${color}16` }}><Icon size={17} /></span><span>{label as string}</span></button>)}</section>}

            {activeNav === "Categories" && <section className="management-section"><div className="section-heading"><div><h2>Categories</h2><p>Organize resources into topics</p></div><button onClick={addCategory}><Plus size={15} /> Add category</button></div>{library.categories.length ? <div className="management-grid">{library.categories.map((category) => <div className="management-card-row" key={category}><button className="management-card" onClick={() => { setSelectedCategory(category); setSelectedTag(""); setActiveNav("All Resources"); }}><Folder size={19} /><strong>{category}</strong><span>{library.resources.filter((item) => item.category === category && !item.archived).length} resources</span></button><div className="management-card-actions"><button className="icon-button" aria-label={`Rename ${category}`} onClick={() => renameCategory(category)}><Settings size={15} /></button><button className="icon-button danger-button" aria-label={`Delete ${category}`} onClick={() => deleteCategory(category)}><Trash2 size={15} /></button></div></div>)}</div> : <div className="empty-state"><Folder size={24} /><h3>No categories yet</h3><p>Create categories when you are ready to organize your library.</p><button className="secondary-button" onClick={addCategory}><Plus size={15} /> Add category</button></div>}</section>}
            {activeNav === "Tags" && <section className="management-section"><div className="section-heading"><div><h2>Tags</h2><p>Labels applied to your resources</p></div><button onClick={addTag}><Plus size={15} /> Add tag</button></div>{allTags.length ? <div className="tag-cloud">{allTags.map((tag) => <div key={tag} className="tag-item"><button className="tag-open" onClick={() => { setSelectedTag(tag); setSelectedCategory(""); setActiveNav("All Resources"); }}><Tag size={14} />{tag}<span>{library.resources.filter((item) => item.tags.includes(tag)).length}</span></button><button className="icon-button" aria-label={`Rename ${tag}`} onClick={() => renameTag(tag)}><Settings size={14} /></button><button className="icon-button danger-button" aria-label={`Delete ${tag}`} onClick={() => deleteTag(tag)}><Trash2 size={14} /></button></div>)}</div> : <div className="empty-state"><Tag size={24} /><h3>No tags yet</h3><p>Add tags from any resource&apos;s editor.</p><button className="secondary-button" onClick={() => openAdd()}>Add a resource</button></div>}</section>}
            {activeNav === "Collections" && <section className="management-section"><div className="section-heading"><div><h2>Your collections</h2><p>Group different kinds of resources together</p></div><button onClick={addCollection}><Plus size={15} /> New collection</button></div>{library.collections.length ? <div className="management-grid">{library.collections.map((collection) => <div className="collection-card" key={collection.id}><button className="collection-open" onClick={() => { setSelectedCollection(collection.id); setActiveNav("All Resources"); }}><FolderHeart size={20} /><strong>{collection.name}</strong><span>{collection.description || "A personal collection"} · {library.resources.filter((item) => item.collectionId === collection.id).length} items</span></button><button className="icon-button" aria-label={`Edit ${collection.name}`} onClick={() => editCollection(collection)}><Settings size={15} /></button><button className="icon-button danger-button" aria-label={`Delete ${collection.name}`} onClick={() => { if (window.confirm(`Delete collection “${collection.name}”? Resources will not be deleted.`)) { changeLibrary((current) => ({ ...current, collections: current.collections.filter((item) => item.id !== collection.id), resources: current.resources.map((item) => item.collectionId === collection.id ? { ...item, collectionId: "" } : item) })); setToast("Collection deleted; resources kept"); } }}><Trash2 size={15} /></button></div>)}</div> : <div className="empty-state"><FolderHeart size={24} /><h3>No collections yet</h3><p>Create a collection to group related resources together.</p><button className="secondary-button" onClick={addCollection}><Plus size={15} /> Create collection</button></div>}</section>}

            {(activeNav === "Dashboard" || !["Categories", "Tags", "Collections"].includes(activeNav)) && <section className="resource-section">
              <div className="section-heading"><div><h2>{activeNav === "Dashboard" ? "Your resources" : selectedCategory || selectedTag || "Resources"}</h2><p>{filteredResources.length} {filteredResources.length === 1 ? "resource" : "resources"}</p></div><div className="section-actions"><button className="filter-toggle" onClick={() => setShowFilters((value) => !value)}><ArrowDownAZ size={15} /> Sort & filters</button>{activeNav === "Dashboard" && <button onClick={() => navigate("All Resources")}>View all <ArrowUpRight size={15} /></button>}</div></div>
              {showFilters && <div className="filter-row"><label>Category<select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}><option value="">Any category</option>{library.categories.map((category) => <option key={category}>{category}</option>)}</select></label><label>Tag<select value={selectedTag} onChange={(event) => setSelectedTag(event.target.value)}><option value="">Any tag</option>{allTags.map((tag) => <option key={tag}>{tag}</option>)}</select></label><label>Sort by<select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>{["Newest first", "Oldest first", "Alphabetical", "Recently updated"].map((sort) => <option key={sort}>{sort}</option>)}</select></label><button className="secondary-button" onClick={() => { setSelectedCategory(""); setSelectedTag(""); setStatusFilter("Any status"); setSortBy("Newest first"); }}>Clear filters</button></div>}
              {filteredResources.length === 0 ? <div className="empty-state"><Search size={24} /><h3>{library.resources.length ? "No matching resources" : "Your library is empty"}</h3><p>{library.resources.length ? "Try clearing the search or adjusting filters." : "Save something useful to get started. Your library syncs across signed-in devices."}</p><button className="add-button" onClick={() => openAdd()}><Plus size={16} /> Add your first resource</button></div> :
                <div className={view === "grid" ? "resource-grid" : "resource-list"}>{filteredResources.map((resource) => {
                  const Icon = iconFor(resource.type);
                  return <article className="resource-card" key={resource.id} onClick={() => openResource(resource)} onKeyDown={(event) => { if (event.key === "Enter") openResource(resource); }} tabIndex={0} role="button" aria-label={`Open ${resource.title}`}>
                    <div className="card-top"><div className="resource-icon"><Icon size={20} /></div><div className="card-actions"><button className={`card-favourite ${resource.favorite ? "selected" : ""}`} aria-label={resource.favorite ? "Remove favourite" : "Add favourite"} onClick={(event) => { event.stopPropagation(); toggleFavorite(resource); }}><Heart size={16} fill={resource.favorite ? "currentColor" : "none"} /></button><button className="card-favourite" aria-label="More options" onClick={(event) => { event.stopPropagation(); setDetailId(resource.id); }}><MoreHorizontal size={17} /></button></div></div>
                    <div className="card-copy"><div className="resource-type">{resource.type}</div><h3>{resource.title}</h3><p>{resource.description || resource.url || resource.content || "No description added."}</p></div>
                    {resource.progress > 0 && <div className="progress-row"><div className="progress-track"><span style={{ width: `${resource.progress}%` }} /></div><small>{resource.progress}%</small></div>}
                    <div className="card-footer"><span className="category-dot" />{resource.category || "Uncategorized"}<span className={`status-badge ${resource.status.toLowerCase().replaceAll(" ", "-")}`}>{resource.status}</span><span className="card-meta">{safeDate(resource.updatedAt)}</span></div>
                  </article>;
                })}</div>}
            </section>}
          </>}
        </div>
      </main>

      {modalType && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalType(""); }}><form className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onSubmit={saveResource}>
        <div className="modal-header"><div><p className="eyebrow">{editingId ? "Edit resource" : "New resource"}</p><h2 id="modal-title">{editingId ? "Update your resource" : "Add to your library"}</h2></div><button type="button" className="icon-button" aria-label="Close" onClick={() => setModalType("")}><X size={19} /></button></div>
        <div className="type-grid">{[...TYPES, ...library.customTypes].map((type) => <button type="button" key={type} className={modalType === type ? "selected" : ""} onClick={() => { setModalType(type); setField("type", type); }}><span>{(() => { const Icon = iconFor(type); return <Icon size={18} />; })()}</span>{type}</button>)}</div>
        <label className="form-field"><span>Resource name <b>*</b></span><input value={formValues.title ?? ""} onChange={(event) => setField("title", event.target.value)} placeholder="Enter a title" autoFocus /></label>
        <label className="form-field"><span>URL <em>Optional</em></span><input type="url" value={formValues.url ?? ""} onChange={(event) => setField("url", event.target.value)} placeholder="https://" /></label>
        <label className="form-field"><span>Description <em>Optional</em></span><textarea value={formValues.description ?? ""} onChange={(event) => setField("description", event.target.value)} placeholder="What is this resource useful for?" /></label>
        <div className="form-two-columns"><label className="form-field"><span>Category</span><input list="category-options" value={formValues.category ?? ""} onChange={(event) => setField("category", event.target.value)} placeholder="Choose or type one" /><datalist id="category-options">{library.categories.map((category) => <option key={category} value={category} />)}</datalist></label><label className="form-field"><span>Status</span><select value={formValues.status ?? "Saved"} onChange={(event) => setField("status", event.target.value)}>{["Saved", "To Explore", "In Progress", "Completed", "Reference"].map((status) => <option key={status}>{status}</option>)}</select></label></div>
        <label className="form-field"><span>Tags <em>Comma-separated</em></span><input value={formValues.tags ?? ""} onChange={(event) => setField("tags", event.target.value)} placeholder="e.g. python, research" /></label>
        <label className="form-field"><span>Collection</span><select value={formValues.collectionId ?? ""} onChange={(event) => setField("collectionId", event.target.value)}><option value="">No collection</option>{library.collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select></label>
        {["Script", "Code Snippet", "Command", "Note", "Step-by-Step Guide"].includes(modalType) && <label className="form-field"><span>{modalType === "Note" ? "Note content" : "Content"}</span><textarea className="large-textarea" value={formValues.content ?? ""} onChange={(event) => setField("content", event.target.value)} placeholder="Write notes, code, or guide steps..." /></label>}
        {["Course", "Book", "Step-by-Step Guide"].includes(modalType) && <label className="form-field"><span>Progress (%)</span><input type="number" min="0" max="100" value={formValues.progress ?? "0"} onChange={(event) => setField("progress", event.target.value)} /></label>}
        <label className="form-field"><span>Personal notes</span><textarea value={formValues.notes ?? ""} onChange={(event) => setField("notes", event.target.value)} placeholder="Private notes for yourself" /></label>
        <label className="form-field"><span>Attachment <em>Up to 1 MB</em></span><input type="file" onChange={handleFile} />{attachment && <span className="attachment-name">{attachment.name} · {(attachment.size / 1024).toFixed(0)} KB <button type="button" onClick={() => setAttachment(undefined)}>Remove</button></span>}</label>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <div className="modal-footer"><button type="button" className="secondary-button" onClick={() => setModalType("")}>Cancel</button><button type="submit" className="add-button"><Check size={16} />{editingId ? "Save changes" : "Save resource"}</button></div>
      </form></div>}

      {resourceById && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailId(""); }}><div className="modal detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title">
        <div className="modal-header"><div><p className="eyebrow">{resourceById.type} · {resourceById.status}</p><h2 id="detail-title">{resourceById.title}</h2></div><button className="icon-button" aria-label="Close details" onClick={() => setDetailId("")}><X size={19} /></button></div>
        {resourceById.description && <p className="detail-description">{resourceById.description}</p>}
        <div className="detail-meta"><span>{resourceById.category || "Uncategorized"}</span><span>Added {safeDate(resourceById.createdAt)}</span><span>Updated {safeDate(resourceById.updatedAt)}</span></div>
        {resourceById.url && <a className="detail-link" href={resourceById.url} target="_blank" rel="noreferrer" onClick={() => updateResource(resourceById.id, { lastOpenedAt: new Date().toISOString() })}>{resourceById.url}<ArrowUpRight size={15} /></a>}
        {resourceById.tags.length > 0 && <div className="detail-tags">{resourceById.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div>}
        {resourceById.content && <pre className="detail-content">{resourceById.content}</pre>}
        {resourceById.notes && <div className="detail-notes"><strong>Personal notes</strong><p>{resourceById.notes}</p></div>}
        {resourceById.progress > 0 && <div className="progress-row detail-progress"><div className="progress-track"><span style={{ width: `${resourceById.progress}%` }} /></div><small>{resourceById.progress}% complete</small></div>}
        {resourceById.attachment && <div className="attachment-download"><FileText size={16} /><span>{resourceById.attachment.name}</span><a href={resourceById.attachment.dataUrl} download={resourceById.attachment.name}><Download size={15} /> Download</a></div>}
        <div className="detail-actions"><button className="secondary-button" onClick={() => openEdit(resourceById)}>Edit</button><button className="secondary-button" onClick={() => duplicateResource(resourceById)}><FolderKanban size={15} />Duplicate</button><button className="secondary-button" onClick={() => toggleFavorite(resourceById)}><Heart size={15} />{resourceById.favorite ? "Unfavourite" : "Favourite"}</button><button className="secondary-button" onClick={() => { updateResource(resourceById.id, { archived: !resourceById.archived }); setDetailId(""); setToast(resourceById.archived ? "Resource restored" : "Resource archived"); }}><Archive size={15} />{resourceById.archived ? "Restore" : "Archive"}</button>{resourceById.content && <button className="secondary-button" onClick={() => copyText(resourceById.content)}><Code2 size={15} />Copy content</button>}<button className="secondary-button danger-button" onClick={() => removeResource(resourceById)}><Trash2 size={15} />Delete</button></div>
      </div></div>}

      {settingsOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}><div className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="modal-header"><div><p className="eyebrow">Signed in as {session.user.email}</p><h2 id="settings-title">Account & backup</h2></div><button className="icon-button" aria-label="Close settings" onClick={() => setSettingsOpen(false)}><X size={19} /></button></div>
        <p className="settings-note">Your resources, categories, collections, and preferences are stored in your Supabase account and sync when you sign in on another device. JSON backup is available as an extra copy.</p>
        <div className="settings-actions"><button className="secondary-button" onClick={downloadBackup}><Download size={16} />Export backup (.json)</button><label className="secondary-button upload-label"><Upload size={16} />Import backup<input type="file" accept="application/json,.json" onChange={importBackup} /></label></div>
        <div className="danger-zone"><div><strong>Delete all account resources</strong><p>Permanently removes every resource and collection belonging to this account.</p></div><button className="secondary-button danger-button" onClick={clearLibrary}><Trash2 size={15} />Clear library</button></div>
        <div className="modal-footer"><button className="secondary-button" onClick={() => void signOut()}>Sign out</button></div>
      </div></div>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
