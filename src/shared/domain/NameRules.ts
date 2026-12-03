/** The longest name the services take, as the administration service does. */
export const NAME_MAX_LENGTH = 255;

/**
 * The rules of a name field of react-hook-form (FEB-22): `required` alone
 * lets a name made of spaces through, which the services keep and which no
 * search finds again. The name is sent trimmed, and bounded as the
 * administration service bounds it.
 */
export const nameRules = (label: string) => ({
  required: `${label} name is required`,
  setValueAs: (value?: string) => value?.trim(),
  validate: (value?: string) =>
    Boolean(value?.trim()) || `${label} name is required`,
  maxLength: {
    value: NAME_MAX_LENGTH,
    message: `${label} name may hold ${NAME_MAX_LENGTH} characters at most`,
  },
});
