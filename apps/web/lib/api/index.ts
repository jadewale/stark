export { apiClient, FetchApiClient, type ApiClient, type ApiRequestOptions } from './client';
export { ApiError, extractApiErrorMessage, isApiError, type ApiErrorInit } from './error';
export { handleFormApiError } from './form-error';
export { createGamesApi, gamesApi, type JoinTeamResult } from './games';
export { createMetaApi, metaApi } from './meta';
export {
  createPlayersApi,
  defaultAvatarCloudUploader,
  MAX_AVATAR_BYTES,
  MockAvatarCloudUploader,
  playersApi,
  validateAvatarFile,
  XhrAvatarCloudUploader,
  type AvatarCloudUploader,
  type AvatarUploadOptions,
  type AvatarUploadResult,
  type PlayersApi,
} from './players';
