// Player profiles and star ratings, shared by the API (validation) and the web app (display).

/** Star ratings are whole numbers from STAR_MIN to STAR_MAX. Enforced by the database. */
export const STAR_MIN = 1;
export const STAR_MAX = 5;

export type StarRating = 1 | 2 | 3 | 4 | 5;

export const STAR_RATINGS: StarRating[] = [1, 2, 3, 4, 5];

/** "Notes / Key Moments" on a rating. Trimmed by the API; blank means no note. */
export const RATING_NOTE_MAX_LENGTH = 280;

/** The profile's categories and attributes, in display order. Keys are stable: the database stores them. */
export const ATTRIBUTE_CATEGORIES = [
  {
    key: 'pace',
    label: 'Pace',
    attributes: [
      { key: 'pace.acceleration', label: 'Acceleration' },
      { key: 'pace.sprint_speed', label: 'Sprint Speed' },
    ],
  },
  {
    key: 'shooting',
    label: 'Shooting',
    attributes: [
      { key: 'shooting.attacking_iq', label: 'Attacking IQ / Positioning' },
      { key: 'shooting.finishing', label: 'Finishing (Inside Box)' },
      { key: 'shooting.shot_power', label: 'Shot Power' },
      { key: 'shooting.long_shots', label: 'Long Shots' },
      { key: 'shooting.penalties_weak_foot', label: 'Penalties & Weak Foot' },
    ],
  },
  {
    key: 'passing',
    label: 'Passing',
    attributes: [
      { key: 'passing.ground_pass', label: 'Ground Pass' },
      { key: 'passing.lofted_pass_crossing', label: 'Lofted Pass / Crossing' },
      { key: 'passing.through_balls_vision', label: 'Through Balls / Vision' },
      { key: 'passing.curve_set_pieces', label: 'Curve & Set Pieces' },
    ],
  },
  {
    key: 'dribbling',
    label: 'Dribbling',
    attributes: [
      { key: 'dribbling.close_control', label: 'Close Dribbling / Ball Control' },
      { key: 'dribbling.first_touch', label: 'First Touch' },
      { key: 'dribbling.agility_balance', label: 'Agility & Balance' },
      { key: 'dribbling.composure_flair', label: 'Composure & Flair' },
    ],
  },
  {
    key: 'defending',
    label: 'Defending',
    attributes: [
      { key: 'defending.defensive_iq_marking', label: 'Defensive IQ / Marking' },
      { key: 'defending.tackling', label: 'Stand & Slide Tackling' },
      { key: 'defending.interceptions_jockeying', label: 'Interceptions & Jockeying' },
      { key: 'defending.blocks_clearances', label: 'Blocks & Clearances' },
    ],
  },
  {
    key: 'physicality',
    label: 'Physicality',
    attributes: [
      { key: 'physicality.stamina_work_rate', label: 'Stamina / Work Rate' },
      { key: 'physicality.strength_aggression', label: 'Strength & Aggression' },
      { key: 'physicality.jumping_aerial', label: 'Jumping & Aerial Duels' },
    ],
  },
] as const;

export type CategoryKey = (typeof ATTRIBUTE_CATEGORIES)[number]['key'];
export type AttributeKey = (typeof ATTRIBUTE_CATEGORIES)[number]['attributes'][number]['key'];

/** Every attribute key, in display order. */
export const ATTRIBUTE_KEYS: AttributeKey[] = ATTRIBUTE_CATEGORIES.flatMap((c) => c.attributes.map((a) => a.key));

export function isAttributeKey(value: string): value is AttributeKey {
  return (ATTRIBUTE_KEYS as string[]).includes(value);
}

/** The caller's own rating of one attribute. */
export interface MyRating {
  id: string;
  stars: StarRating;
  note: string | null;
}

export interface AttributeScore {
  key: AttributeKey;
  label: string;
  /** Average stars across every rater, the player's own rating included. Null when nobody has rated it. */
  average: number | null;
  /** How many people rated this attribute. */
  count: number;
  /** The signed-in caller's rating of this attribute on this player, or null. */
  myRating: MyRating | null;
}

export interface CategoryScore {
  key: CategoryKey;
  label: string;
  /** Average of the category's rated attribute averages. Null when none is rated. */
  average: number | null;
  attributes: AttributeScore[];
}

/** GET /api/players/me and GET /api/players/:id */
export interface PlayerProfile {
  id: string;
  name: string;
  /** Avatar URL: an uploaded picture, else the Google photo, else null. */
  image: string | null;
  /** Average of every rated attribute average. Null when nothing is rated. */
  overall: number | null;
  /** True when this is the signed-in caller's own profile. */
  isMe: boolean;
  /** Every category and attribute, in ATTRIBUTE_CATEGORIES order, rated or not. */
  categories: CategoryScore[];
}

/** One rater's rating of one attribute. GET /api/players/:id/attributes/:key/ratings returns these, newest first. */
export interface AttributeRating {
  /** The rating id. The profile's owner passes it to DELETE /api/players/me/notes/:ratingId to clear the note. */
  id: string;
  raterId: string;
  raterName: string;
  raterImage: string | null;
  stars: StarRating;
  note: string | null;
  /** ISO 8601 */
  updatedAt: string;
}

/** PUT /api/players/:id/ratings/:key body. A missing or blank note stores no note. */
export interface RateAttributeRequest {
  stars: StarRating;
  note?: string | null;
}

/**
 * POST /api/players/me/avatar/signature. The browser POSTs multipart form data to `uploadUrl`
 * with every entry of `fields` plus `file`, then sends the returned `secure_url` to PUT /api/players/me/avatar.
 */
export interface AvatarUploadSignature {
  /** https://api.cloudinary.com/v1_1/<cloud>/image/upload */
  uploadUrl: string;
  /** Check the file size before uploading; larger files are rejected. */
  maxFileBytes: number;
  /** Accepted image formats, also enforced by the signed upload. */
  allowedFormats: string[];
  /** Send each as a form field, exactly as given. */
  fields: {
    api_key: string;
    timestamp: string;
    signature: string;
    folder: string;
    public_id: string;
    overwrite: 'true';
    allowed_formats: string;
  };
}

/** PUT /api/players/me/avatar body: the `secure_url` Cloudinary returned. */
export interface SetAvatarRequest {
  url: string;
}
