"use client";

import { useEffect, useState, useCallback } from "react";
import { MISSION_TEMPLATES } from "@artwalk/missions";
import type { MissionPin, MissionTemplate } from "@artwalk/missions";

export type NearbyMission = MissionPin & { isActive: boolean; distanceMeters?: number };

interface ServerMission {
  id: string;
  template_id: string;
  activation_radius_m: number;
  completion_count: number;
  expires_at?: string | null;
  lat: number;
  lng: number;
  template: MissionTemplate | null;
  completed_today: boolean;
  is_active: boolean;
  distance_m?: number;
}

function toNearbyMission(row: ServerMission): NearbyMission | null {
  const template = MISSION_TEMPLATES.find((t) => t.id === row.template_id) ?? row.template;
  if (!template) return null;
  return {
    id: row.id,
    templateId: row.template_id,
    template,
    lat: row.lat,
    lng: row.lng,
    activationRadius: row.activation_radius_m,
    completionCount: row.completion_count,
    completedByWalkerToday: row.completed_today,
    ...(row.expires_at ? { expiresAt: row.expires_at } : {}),
    isActive: row.is_active,
    ...(row.distance_m !== undefined ? { distanceMeters: row.distance_m } : {}),
  };
}

export function useMissions(lat: number | null, lng: number | null) {
  const [missions, setMissions] = useState<NearbyMission[]>([]);
  const [loading, setLoading]   = useState(false);

  const fetchMissions = useCallback(async () => {
    if (lat === null || lng === null) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/nearby-missions?lat=${lat}&lng=${lng}&radius=300`,
        {
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
          },
        }
      );

      if (res.ok) {
        const json = await res.json() as { missions?: ServerMission[] };
        setMissions(
          (json.missions ?? [])
            .map(toNearbyMission)
            .filter((m): m is NearbyMission => m !== null)
        );
      }
    } finally {
      setLoading(false);
    }
  }, [lat, lng]);

  useEffect(() => {
    fetchMissions();
    // Re-poll every 60s — missions don't change that fast
    const id = setInterval(fetchMissions, 60_000);
    return () => clearInterval(id);
  }, [fetchMissions]);

  const activeMissions = missions.filter((m) => m.isActive && !m.completedByWalkerToday);

  return { missions, activeMissions, loading, refresh: fetchMissions };
}
