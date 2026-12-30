import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryKeys";
import { unwrapQueryResponse } from "@/shared/infrastructure/queryClient";
import { getPasswordPolicy } from "../api/AuthRepository";
import {
  DEFAULT_PASSWORD_POLICY,
  describePasswordPolicy,
  isPasswordAllowed,
  type PasswordPolicy,
} from "../domain/PasswordPolicy";

const PASSWORD_POLICY_STALE_TIME_MS = 10 * 60_000;

/** The configured password policy, with a validate rule for the forms. */
export const usePasswordPolicy = () => {
  const { data } = useQuery<PasswordPolicy>({
    queryKey: queryKeys.auth.passwordPolicy(),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await getPasswordPolicy(signal),
        "Could not read the password policy.",
      );
      return response.data ?? DEFAULT_PASSWORD_POLICY;
    },
    staleTime: PASSWORD_POLICY_STALE_TIME_MS,
  });

  // On loading or failure the default rule stays: the server checks anyway
  const policy = data ?? DEFAULT_PASSWORD_POLICY;
  const message = describePasswordPolicy(policy);
  return {
    policy,
    message,
    validate: (value: string) => isPasswordAllowed(policy, value) || message,
  };
};
