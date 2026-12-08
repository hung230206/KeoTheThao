"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  api,
  footballPositions,
  genders,
  initials,
  levels,
  type PublicProfile,
} from "../lib/api";

export function ProfileAvatar({
  user,
  large,
}: {
  user: Pick<PublicProfile, "name" | "avatarUrl">;
  large?: boolean;
}) {
  const size = large ? 72 : 36;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <span className={large ? "avatar huge" : "avatar"} aria-hidden="true">
      {user.avatarUrl && failedUrl !== user.avatarUrl ? (
        <Image
          src={user.avatarUrl}
          alt=""
          width={size}
          height={size}
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(user.avatarUrl)}
        />
      ) : (
        initials(user.name)
      )}
    </span>
  );
}

export function ProfileTags({ user }: { user: PublicProfile }) {
  return (
    <ul
      className="position-tags profile-tags"
      aria-label="Trình độ và vị trí yêu thích"
    >
      <li className="position-tag">{levels[user.level]}</li>
      {user.preferredPositions.map((position) => (
        <li className="position-tag" key={position}>
          {footballPositions[position]}
        </li>
      ))}
    </ul>
  );
}

export function PublicUserProfile({ id }: { id: string }) {
  const [result, setResult] = useState<
    { id: string; user: PublicProfile } | { id: string; error: string } | null
  >(null);

  useEffect(() => {
    let active = true;
    api<PublicProfile>(`/users/${encodeURIComponent(id)}`).then(
      (user) => {
        if (active) setResult({ id, user });
      },
      (error: Error) => {
        if (active) setResult({ id, error: error.message });
      },
    );
    return () => {
      active = false;
    };
  }, [id]);

  if (!result || result.id !== id)
    return <p className="notice">Đang tải hồ sơ…</p>;
  if ("error" in result)
    return (
      <p className="error" role="alert">
        {result.error}
      </p>
    );
  const { user } = result;
  const details = [
    user.age && `${user.age} tuổi`,
    user.gender && genders[user.gender],
  ].filter(Boolean);
  return (
    <section className="profile-identity" aria-label="Hồ sơ công khai">
      <ProfileAvatar user={user} large />
      <h1>{user.name}</h1>
      {details.length > 0 && <p>{details.join(" · ")}</p>}
      <ProfileTags user={user} />
    </section>
  );
}
