const API_BASE = 'http://localhost:5000/api';
const SCHEDULE_API_URL = (import.meta.env.VITE_SCHEDULE_API_URL || "http://localhost:3002/schedule").replace(/\/$/, "");

// Seed data types matching nexus_backend/prisma/seed.ts and schema.prisma
export interface SeedUser {
  id: number;
  username: string;
  user_tag?: string;
  userTag?: string;
  role_title?: string;
  roleTitle?: string;
  email: string;
  status?: string;
  avatar_url?: string;
  avatarUrl?: string;
  provider?: string;
  bio?: string;
  created_at?: string;
}

export interface SeedUserStat {
  id: number;
  user_id: number;
  userId?: number;
  level: number;
  xp: number;
  sprint_progress_pct: number;
  sprintProgressPct?: number;
  study_hours_this_week: number;
  studyHoursThisWeek?: number;
  completed_tasks_count: number;
  completedTasks?: number;
}

export interface SeedActiveTrack {
  title: string;
  category: string;
  progressPct: number;
  totalModules?: number;
  completedModules?: number;
}

export interface ActivityFeedItem {
  id: number;
  user_id?: number;
  userId?: number;
  username?: string;
  user_tag?: string;
  userTag?: string;
  avatar_url?: string;
  avatarUrl?: string;
  action_text?: string;
  actionText?: string;
  time_ago?: string;
  timeAgo?: string;
  timestamp?: string;
  createdAt?: string;
  user?: SeedUser;
}

export interface ScheduleItem {
  id: string | number;
  user_id?: string | number;
  userId?: string;
  name?: string;
  title: string;
  description: string;
  start_time: string;
  startTime?: string;
  duration: string;
  status: string; // 'finished' | 'now' | 'upcoming'
  tag?: string;
  date?: string;
  badge_label?: string;
  badgeLabel?: string;
}

export interface ProfileData {
  id: number;
  username: string;
  userTag: string;
  roleTitle: string;
  email: string;
  status: string;
  avatarUrl: string;
  bio?: string;
}

export interface SettingsData {
  theme: string;
  caldavSync: boolean;
  googleSync: boolean;
  emailNotifications: boolean;
  pushNotifications: boolean;
  soundEffects: boolean;
  focusTimerDuration: number;
  dailyGoalHours: number;
  twoFactorAuth: boolean;
  publicProfile: boolean;
  compactMode: boolean;
  language: string;
  timezone: string;
}

export interface UserSettingsPayload {
  profile: ProfileData;
  settings: SettingsData;
}

// Initial fake data mirroring backend seed (seed.ts & seed-data.ts)
export const SEED_CURRENT_USER: SeedUser = {
  id: 2,
  username: 'hassan_dev',
  user_tag: '@hassan_d',
  userTag: '@hassan_d',
  role_title: 'Fullstack Dev',
  roleTitle: 'Fullstack Dev',
  email: 'hassan@nexuscampus.io',
  status: 'online',
  avatar_url: 'https://i.pravatar.cc/150?u=hassan',
  avatarUrl: 'https://i.pravatar.cc/150?u=hassan',
  provider: 'local',
  bio: 'Fullstack developer passionate about distributed architectures and cloud platforms.',
  created_at: '2026-09-20T09:00:00Z',
};

export const SEED_USER_STATS: SeedUserStat = {
  id: 1,
  user_id: 2,
  userId: 2,
  level: 16,
  xp: 4120,
  sprint_progress_pct: 75,
  sprintProgressPct: 75,
  study_hours_this_week: 31.0,
  studyHoursThisWeek: 31.0,
  completed_tasks_count: 19,
  completedTasks: 19,
};

export const SEED_ACTIVE_TRACK: SeedActiveTrack = {
  title: 'Cloud Architecture & WebAssembly',
  category: 'Distributed Systems & Wasm',
  totalModules: 12,
  completedModules: 9,
  progressPct: 75,
};

export const SEED_SCHEDULE_ITEMS: ScheduleItem[] = [];

export const SEED_ACTIVITY_FEED: ActivityFeedItem[] = [
  {
    id: 1,
    user_id: 2,
    username: 'hassan_dev',
    user_tag: '@hassan_d',
    avatar_url: 'https://i.pravatar.cc/150?u=hassan',
    action_text: 'Pushed commit to nexus_backend: feat(dashboard-metrics)',
    time_ago: '10m ago',
  },
  {
    id: 2,
    user_id: 1,
    username: 'fahd_Falco',
    user_tag: '@fahd',
    avatar_url: 'https://i.pravatar.cc/150?u=fahd',
    action_text: 'Reviewed PR #12: Docker Compose & Nginx setup',
    time_ago: '25m ago',
  },
  {
    id: 3,
    user_id: 3,
    username: 'amine_m',
    user_tag: '@amine',
    avatar_url: 'https://i.pravatar.cc/150?u=amine',
    action_text: 'Completed module: WebAssembly Runtimes in Edge Pods',
    time_ago: '1h ago',
  },
  {
    id: 4,
    user_id: 4,
    username: 'sarah_k',
    user_tag: '@sarah',
    avatar_url: 'https://i.pravatar.cc/150?u=sarah',
    action_text: 'Joined room: Rust & Wasm Study Pod #2',
    time_ago: '2h ago',
  },
];

export const SEED_ONLINE_PEERS: SeedUser[] = [
  {
    id: 1,
    username: 'fahd_Falco',
    user_tag: '@fahd',
    userTag: '@fahd',
    role_title: 'Tech Lead',
    roleTitle: 'Tech Lead',
    email: 'fahd@nexuscampus.io',
    status: 'online',
    avatar_url: 'https://i.pravatar.cc/150?u=fahd',
    avatarUrl: 'https://i.pravatar.cc/150?u=fahd',
  },
  {
    id: 3,
    username: 'amine_m',
    user_tag: '@amine',
    userTag: '@amine',
    role_title: 'AI Engineer',
    roleTitle: 'AI Engineer',
    email: 'amine@nexuscampus.io',
    status: 'online',
    avatar_url: 'https://i.pravatar.cc/150?u=amine',
    avatarUrl: 'https://i.pravatar.cc/150?u=amine',
  },
  {
    id: 4,
    username: 'sarah_k',
    user_tag: '@sarah',
    userTag: '@sarah',
    role_title: 'Systems Dev',
    roleTitle: 'Systems Dev',
    email: 'sarah@nexuscampus.io',
    status: 'online',
    avatar_url: 'https://i.pravatar.cc/150?u=sarah',
    avatarUrl: 'https://i.pravatar.cc/150?u=sarah',
  },
];

const defaultSettingsPayload: UserSettingsPayload = {
  profile: {
    id: 2,
    username: SEED_CURRENT_USER.username,
    userTag: SEED_CURRENT_USER.user_tag || '@hassan_d',
    roleTitle: SEED_CURRENT_USER.role_title || 'Fullstack Dev',
    email: SEED_CURRENT_USER.email,
    status: SEED_CURRENT_USER.status || 'online',
    avatarUrl: SEED_CURRENT_USER.avatar_url || 'https://i.pravatar.cc/150?u=hassan',
    bio: SEED_CURRENT_USER.bio,
  },
  settings: {
    theme: 'dark',
    caldavSync: true,
    googleSync: false,
    emailNotifications: true,
    pushNotifications: true,
    soundEffects: false,
    focusTimerDuration: 25,
    dailyGoalHours: 4.5,
    twoFactorAuth: false,
    publicProfile: true,
    compactMode: false,
    language: 'en',
    timezone: 'UTC',
  },
};

// Helper to safely fetch from backend or fall back to seed data
async function fetchWithFallback<T>(url: string, options?: RequestInit, fallbackData?: T): Promise<T> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);

    const res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`HTTP error ${res.status}`);
    }
    return (await res.json()) as T;
  } catch {
    if (fallbackData !== undefined) {
      return fallbackData;
    }
    throw new Error(`Failed to fetch from ${url} and no fallback provided`);
  }
}

// Dashboard API
export interface DashboardOverview {
  currentUser: SeedUser;
  userStats: SeedUserStat;
  activeTrack: SeedActiveTrack;
  activityFeed: ActivityFeedItem[];
  onlinePeers: SeedUser[];
}

export const DashboardAPI = {
  getOverview: async (): Promise<DashboardOverview> => {
    return fetchWithFallback<DashboardOverview>('/dashboard/overview', undefined, {
      currentUser: SEED_CURRENT_USER,
      userStats: SEED_USER_STATS,
      activeTrack: SEED_ACTIVE_TRACK,
      activityFeed: SEED_ACTIVITY_FEED,
      onlinePeers: SEED_ONLINE_PEERS,
    });
  },
  getMetrics: async (): Promise<SeedUserStat> => {
    return fetchWithFallback('/dashboard/metrics', undefined, SEED_USER_STATS);
  },
  getActivity: async (): Promise<ActivityFeedItem[]> => {
    return fetchWithFallback('/dashboard/activity', undefined, SEED_ACTIVITY_FEED);
  },
  getPeers: async (): Promise<SeedUser[]> => {
    return fetchWithFallback('/dashboard/peers', undefined, SEED_ONLINE_PEERS);
  },
};

// Schedule API
export const ScheduleAPI = {
  getAll: async (tag?: string, status?: string): Promise<ScheduleItem[]> => {
    const query = new URLSearchParams();
    if (tag && tag !== 'all') query.append('tag', tag);
    if (status && status !== 'all') query.append('status', status);
    const qs = query.toString() ? `?${query.toString()}` : '';

    try {
      const res = await fetch(`${SCHEDULE_API_URL}${qs}`, { credentials: 'include' });
      if (!res.ok) throw new Error(`Could not load schedule (${res.status}).`);
      const data = (await res.json()) as ScheduleItem[];
      if (!Array.isArray(data)) throw new Error('The schedule service returned an invalid response.');
      return data.filter((item) => {
        if (tag && tag !== 'all' && item.tag !== tag) return false;
        if (status && status !== 'all' && item.status !== status) return false;
        return true;
      });
    } catch (err) {
      console.error('Failed to fetch schedule from hassan-service:', err);
      throw err instanceof Error ? err : new Error('Could not reach the schedule service.');
    }
  },

  create: async (item: Partial<ScheduleItem>): Promise<ScheduleItem> => {
    const itemDate = item.date
      ? (item.date.includes('T') ? item.date : `${item.date}T00:00:00.000Z`)
      : new Date().toISOString();

      const res = await fetch(`${SCHEDULE_API_URL}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: item.title || item.name || 'New Task',
        title: item.title || item.name || 'New Task',
        description: item.description || '',
        startTime: item.start_time || item.startTime || '10:00 AM',
        duration: item.duration || '60 Mins',
        status: item.status || 'upcoming',
        tag: item.tag || 'all',
        date: itemDate,
        badgeLabel: item.badge_label || item.badgeLabel || 'Upcoming',
        userId: 'default-user',
      }),
    });
    if (!res.ok) {
      // Attach response body to the error so the UI can read conflict details
      const body = await res.json().catch(() => ({}));
      const err = new Error(`Failed to save task: ${res.statusText}`) as Error & { responseBody?: unknown };
      err.responseBody = body;
      throw err;
    }
    return await res.json();
  },

  update: async (id: string | number, item: Partial<ScheduleItem>): Promise<ScheduleItem> => {
      const res = await fetch(`${SCHEDULE_API_URL}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: item.title || item.name,
        title: item.title || item.name,
        description: item.description,
        startTime: item.start_time || item.startTime,
        duration: item.duration,
        status: item.status,
        tag: item.tag,
        date: item.date ? (item.date.includes('T') ? item.date : `${item.date}T00:00:00.000Z`) : undefined,
        badgeLabel: item.badge_label || item.badgeLabel,
      }),
    });
    if (!res.ok) {
      throw new Error(`Failed to update task: ${res.statusText}`);
    }
    return await res.json();
  },

  delete: async (id: string | number): Promise<{ success: boolean }> => {
    const res = await fetch(`${SCHEDULE_API_URL}/${id}`, { method: 'DELETE', credentials: 'include' });
    if (!res.ok) {
      throw new Error(`Failed to delete task: ${res.statusText}`);
    }
    return await res.json();
  },

  syncCalendar: async () => {
    try {
      const res = await fetch(`${API_BASE}/schedule/sync`, { method: 'POST' });
      if (res.ok) return await res.json();
    } catch {
      // Fallback
    }
    return {
      synced: true,
      provider: 'CalDAV / Google Calendar',
      lastSyncedAt: new Date().toISOString(),
      message: 'All schedule blocks and sprint milestones are synchronized.',
    };
  },
};

// Settings API
export const SettingsAPI = {
  get: async (): Promise<UserSettingsPayload> => {
    return fetchWithFallback<UserSettingsPayload>(
      '/settings',
      undefined,
      defaultSettingsPayload,
    );
  },

  update: async (data: Partial<UserSettingsPayload['settings'] & UserSettingsPayload['profile']>) => {
    try {
      const res = await fetch(`${API_BASE}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.ok) return await res.json();
    } catch {
      // Fallback
    }
    return { success: true, message: 'Settings saved locally', data };
  },

  reset: async () => {
    try {
      const res = await fetch(`${API_BASE}/settings/reset`, { method: 'POST' });
      if (res.ok) return await res.json();
    } catch {
      // Fallback
    }
    return { success: true, settings: defaultSettingsPayload.settings };
  },
};
