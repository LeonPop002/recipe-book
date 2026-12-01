import { useState } from 'react';
import { Link } from 'react-router-dom';
import { THERMO_LABELS } from '../lib/constants';
import { closestProfiles, describeProfile, profilesWithBurners } from '../lib/grill';
import type { BurnerLevel, Grill, GrillProfile } from '../lib/types';
import { BurnerDisplay } from './Burners';

/** Suggest a profile from the temperature only when one is this close (°C). */
export const TEMP_SUGGEST_RANGE = 15;

export function diffText(diff: number): string {
  if (diff === 0) return 'בדיוק';
  return diff > 0 ? `${diff}° מעל` : `${-diff}° מתחת`;
}

/** A linked profile as shown in a recipe or a step: name (link), burners, temperature and zone. */
export function ProfileSummary({
  profile,
  grill,
  size = 'md',
  showGrill = false,
}: {
  profile: GrillProfile;
  grill?: Grill | null;
  size?: 'sm' | 'md' | 'lg';
  showGrill?: boolean;
}) {
  return (
    <div className={`profile-summary ps-${size}`}>
      <Link to={`/grill/${profile.id}`} className="profile-link">
        <span aria-hidden="true">🔥</span> {profile.name}
        {profile.tempC != null && <span className="profile-temp">{profile.tempC}°C</span>}
      </Link>
      <BurnerDisplay burners={profile.burners} names={grill?.burnerNames} size={size} />
      <span className="profile-meta">
        {showGrill && grill ? `${grill.name} · ` : ''}
        {describeProfile(profile, grill)}
        {size === 'lg' && profile.tempC != null && ` · נמדד ב${THERMO_LABELS[profile.measuredAt]}`}
      </span>
    </div>
  );
}

/** <select> of profiles, grouped by grill when there is more than one. */
export function ProfileSelect({
  value,
  onChange,
  profiles,
  grills,
  label,
  autoFocus,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  profiles: GrillProfile[];
  grills: Grill[];
  label: string;
  autoFocus?: boolean;
}) {
  const option = (p: GrillProfile) => (
    <option key={p.id} value={p.id}>
      {p.name}
      {p.tempC != null ? ` · ${p.tempC}°C` : ''}
    </option>
  );
  return (
    <select aria-label={label} value={value ?? ''} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">ללא פרופיל</option>
      {grills.length > 1
        ? grills.map((g) => {
            const list = profiles.filter((p) => p.grillId === g.id);
            return list.length ? (
              <optgroup key={g.id} label={g.name}>
                {list.map(option)}
              </optgroup>
            ) : null;
          })
        : profiles.map(option)}
    </select>
  );
}

/**
 * Linking a recipe or a step to a grill profile, in the edit form.
 * - Not linked: a "+ פרופיל גריל" chip, plus a suggestion when the burners (or the temperature) fit a profile.
 * - Linked: the profile's burners (read-only), a select to change it, and "הסרה".
 * Linking clears the item's own burners (the profile is the source of truth); unlinking copies them back.
 */
export function ProfileLink({
  value,
  burners,
  tempC,
  profiles,
  grills,
  label,
  selectLabel = label,
  onLink,
}: {
  value: string | null;
  burners: BurnerLevel[] | null;
  tempC: number | null;
  profiles: GrillProfile[];
  grills: Grill[];
  label: string;
  /** Accessible name of the select, when several are on the page. */
  selectLabel?: string;
  onLink: (profileId: string | null, burners: BurnerLevel[] | null) => void;
}) {
  const [picking, setPicking] = useState(false);
  const profile = value ? profiles.find((p) => p.id === value) : undefined;
  const grillOf = (p: GrillProfile) => grills.find((g) => g.id === p.grillId);

  const link = (id: string | null) => {
    setPicking(false);
    if (id) onLink(id, null);
    else onLink(null, profile ? [...profile.burners] : burners);
  };

  if (profile || picking) {
    return (
      <div className="profile-edit">
        <div className="profile-edit-head">
          <span className="field-label">{label}</span>
          <button type="button" className="link-btn" onClick={() => link(null)}>
            הסרה
          </button>
        </div>
        <ProfileSelect value={value} onChange={link} profiles={profiles} grills={grills} label={selectLabel} autoFocus={picking && !profile} />
        {profile && <ProfileSummary profile={profile} grill={grillOf(profile)} size="sm" />}
      </div>
    );
  }

  if (profiles.length === 0) return null;
  const byBurners = profilesWithBurners(profiles, burners)[0];
  const byTemp =
    !byBurners && !burners && tempC != null
      ? closestProfiles(profiles, tempC).find((m) => Math.abs(m.diff) <= TEMP_SUGGEST_RANGE)?.profile
      : undefined;
  const suggestion = byBurners ?? byTemp;

  return (
    <>
      <button type="button" className="chip-btn" onClick={() => setPicking(true)}>
        🔥 + {label}
      </button>
      {suggestion && (
        <button type="button" className="chip-btn suggest" onClick={() => link(suggestion.id)}>
          💡 {byBurners ? 'כמו בפרופיל' : `ל־${tempC}°C`}: {suggestion.name}
        </button>
      )}
    </>
  );
}

/** Small card in the profiles list. */
export function ProfileCard({ profile, grill }: { profile: GrillProfile; grill?: Grill | null }) {
  return (
    <Link to={`/grill/${profile.id}`} className="profile-card">
      <div className="profile-card-head">
        <span className="profile-card-name">{profile.name}</span>
        <span className="profile-card-temp">{profile.tempC != null ? `${profile.tempC}°C` : '—'}</span>
      </div>
      <BurnerDisplay burners={profile.burners} names={grill?.burnerNames} size="sm" />
      <span className="profile-meta">
        {describeProfile(profile, grill)}
        {profile.tempC != null && ` · ${THERMO_LABELS[profile.measuredAt]}`}
      </span>
    </Link>
  );
}
