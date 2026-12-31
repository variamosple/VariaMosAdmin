import { ResponseModel } from "@variamosple/variamos-components";
import { apiPath } from "@/shared/api/apiPath";
import { noData, parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { LANGUAGES_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import type { Language } from "../domain/Entity/Language";
import type { LanguagesFilter } from "../domain/Entity/LanguageFilter";
import { languageSchema, languagesSchema } from "./languageSchemas";

// The languages service stops on some requests it refuses (FEB-03): a
// malformed id, or an update without a name or a state. The screen never
// sends them; the service itself is for the Languages team to fix
const isLanguageId = (id?: number) => Number.isInteger(id) && Number(id) > 0;

export const LANGUAGE_ID_REFUSED =
  "This language has no valid id: it cannot be changed from this screen.";
export const LANGUAGE_NAME_REQUIRED =
  "This language has no name: give it one with Edit first.";
const LANGUAGE_STATE_REQUIRED = "Choose a state for the language.";

const refusalOf = (request: Partial<Language>): string | null => {
  if (!isLanguageId(request.id)) return LANGUAGE_ID_REFUSED;
  if (!request.name?.trim()) return LANGUAGE_NAME_REQUIRED;
  if (!request.stateAccept) return LANGUAGE_STATE_REQUIRED;
  return null;
};

const refused = <T>(transactionId: string, message: string) =>
  Promise.resolve(new ResponseModel<T>(transactionId).withError(400, message));

export const queryLanguages = (
  filter: LanguagesFilter,
  signal?: AbortSignal,
): Promise<ResponseModel<Language[]>> => {
  const failure =
    "Error when trying to query language, please try again later.";
  return LANGUAGES_CLIENT.get("/v1/admin/languages", { params: filter, signal })
    .then((response) => parseResponse(languagesSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const deleteLanguage = (
  languageId: number,
): Promise<ResponseModel<void>> => {
  if (!isLanguageId(languageId)) {
    return refused("deleteLanguage", LANGUAGE_ID_REFUSED);
  }
  const failure =
    "Error when trying to delete the language, please try again later.";
  return LANGUAGES_CLIENT.delete(apiPath`/v1/admin/languages/${languageId}`)
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const updateLanguage = (
  request: Partial<Language>,
): Promise<ResponseModel<Language>> => {
  const refusal = refusalOf(request);
  if (refusal) return refused("updateLanguage", refusal);
  const failure = `Error when trying to update the language with id: ${request.id}, please try again later.`;
  return LANGUAGES_CLIENT.put(
    apiPath`/v1/admin/languages/${request.id ?? ""}`,
    request,
  )
    .then((response) => parseResponse(languageSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};
