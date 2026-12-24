import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ATTRIBUTE_CATEGORIES,
  ATTRIBUTE_KEYS,
  RATING_NOTE_MAX_LENGTH,
  STAR_MAX,
  STAR_MIN,
  STAR_RATINGS,
  type AttributeKey,
  type AttributeRating,
  type AttributeScore,
  type AvatarUploadSignature,
  type CategoryKey,
  type CategoryScore,
  type MyRating,
  type PlayerProfile,
  type RateAttributeRequest,
  type SetAvatarRequest,
  type StarRating,
} from '@stark/shared';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

const CATEGORY_KEYS = ATTRIBUTE_CATEGORIES.map((c) => c.key);
const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
export const starsProperty = { enum: STAR_RATINGS, enumName: 'StarRating', example: 4 };
export const attributeKeyProperty = { enum: ATTRIBUTE_KEYS, enumName: 'AttributeKey', example: 'pace.acceleration' };
const average = (of: string) => ({ type: Number, nullable: true, example: 3.67, description: `${of}, 2 decimals. Null when unrated.` });

export class RateAttributeDto implements RateAttributeRequest {
  @ApiProperty({ ...starsProperty, description: `Whole stars from ${STAR_MIN} to ${STAR_MAX}.` })
  @Type(() => Number)
  @IsIn(STAR_RATINGS)
  stars!: StarRating;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: RATING_NOTE_MAX_LENGTH,
    example: 'Scored a worldie from 30 yards.',
    description: `Notes / Key Moments, up to ${RATING_NOTE_MAX_LENGTH} characters after trimming. Blank or missing stores no note.`,
  })
  @trim
  @IsOptional()
  @IsString()
  @MaxLength(RATING_NOTE_MAX_LENGTH)
  note?: string | null;
}

export class SetAvatarDto implements SetAvatarRequest {
  @ApiProperty({
    example: 'https://res.cloudinary.com/<cloud>/image/upload/v1700000000/<folder>/avatars/<your user id>.jpg',
    description: 'The secure_url Cloudinary returned for the signed upload. Must be your own avatar in our cloud and folder.',
  })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  url!: string;
}

export class MyRatingDto implements MyRating {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty(starsProperty) stars!: StarRating;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
}

export class AttributeScoreDto implements AttributeScore {
  @ApiProperty(attributeKeyProperty) key!: AttributeKey;
  @ApiProperty({ example: 'Acceleration' }) label!: string;
  @ApiProperty(average('Average stars across every rater, the player included')) average!: number | null;
  @ApiProperty({ example: 3, description: 'How many people rated it.' }) count!: number;
  @ApiProperty({ type: MyRatingDto, nullable: true, description: "The caller's own rating, or null." }) myRating!: MyRating | null;
}

export class CategoryScoreDto implements CategoryScore {
  @ApiProperty({ enum: CATEGORY_KEYS, enumName: 'CategoryKey', example: 'pace' }) key!: CategoryKey;
  @ApiProperty({ example: 'Pace' }) label!: string;
  @ApiProperty(average('Mean of the rated attribute averages')) average!: number | null;
  @ApiProperty({ type: [AttributeScoreDto] }) attributes!: AttributeScore[];
}

export class PlayerProfileDto implements PlayerProfile {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Sam Okafor' }) name!: string;
  @ApiProperty({ type: String, nullable: true, description: 'Uploaded avatar, else the Google photo, else null.' }) image!: string | null;
  @ApiProperty(average('Mean of every rated attribute average')) overall!: number | null;
  @ApiProperty({ description: "True on the caller's own profile." }) isMe!: boolean;
  @ApiProperty({ type: [CategoryScoreDto] }) categories!: CategoryScore[];
}

export class AttributeRatingDto implements AttributeRating {
  @ApiProperty({ format: 'uuid', description: 'Pass to DELETE /api/players/me/notes/{ratingId} to clear the note.' }) id!: string;
  @ApiProperty({ format: 'uuid' }) raterId!: string;
  @ApiProperty() raterName!: string;
  @ApiProperty({ type: String, nullable: true }) raterImage!: string | null;
  @ApiProperty(starsProperty) stars!: StarRating;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

class AvatarUploadFieldsDto {
  @ApiProperty() api_key!: string;
  @ApiProperty() timestamp!: string;
  @ApiProperty() signature!: string;
  @ApiProperty() folder!: string;
  @ApiProperty() public_id!: string;
  @ApiProperty({ enum: ['true'] }) overwrite!: 'true';
  @ApiProperty({ example: 'jpg,png,webp,gif' }) allowed_formats!: string;
}

export class AvatarUploadSignatureDto implements AvatarUploadSignature {
  @ApiProperty({ example: 'https://api.cloudinary.com/v1_1/<cloud>/image/upload' }) uploadUrl!: string;
  @ApiProperty({ example: 5 * 1024 * 1024 }) maxFileBytes!: number;
  @ApiProperty({ type: [String], example: ['jpg', 'png', 'webp', 'gif'] }) allowedFormats!: string[];
  @ApiProperty({ type: AvatarUploadFieldsDto, description: 'POST each as a multipart field to uploadUrl, plus `file`.' })
  fields!: AvatarUploadSignature['fields'];
}
