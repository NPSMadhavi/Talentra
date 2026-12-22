import { zodResolver } from "@hookform/resolvers/zod";
import { profileSchema, type ProfileInput } from "@verity/shared";
import { Controller, useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { useMe, useSaveProfile } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { InlineError } from "@/components/ui/feedback";
import { Check, Shield } from "@/components/ui/icons";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { useApply } from "./ApplyLayout";

export function ProfileFields({ form, cityPlaceholder }: { form: ReturnType<typeof useForm<ProfileInput>>; cityPlaceholder?: string }) {
  const { register, formState, control } = form;
  const err = (k: keyof ProfileInput) => formState.errors[k]?.message;
  const inputCls = (hasErr?: boolean) =>
    `w-full rounded-[12px] border px-3.5 py-3 text-[14px] text-[#0f1b3d] outline-none transition placeholder:text-[#a3acbf] ${
      hasErr
        ? "border-[#c2362f] bg-[#fdeeed]"
        : "border-[#d3dae5] bg-white focus:border-[#1a77a7] focus:shadow-[0_0_0_4px_#eaf4f9]"
    }`;

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div>
        <label htmlFor="firstName" className="mb-1.5 block text-[13px] font-semibold text-[#0f1b3d]">
          First name <span className="text-[#c2362f]">*</span>
        </label>
        <input
          id="firstName"
          autoComplete="given-name"
          placeholder="First name"
          className={inputCls(!!formState.errors.firstName)}
          {...register("firstName")}
          aria-invalid={!!formState.errors.firstName}
        />
        {err("firstName") && <p className="mt-1.5 text-[12px] font-medium text-[#c2362f]">{err("firstName")}</p>}
      </div>

      <div>
        <label htmlFor="lastName" className="mb-1.5 block text-[13px] font-semibold text-[#0f1b3d]">
          Last name <span className="text-[#c2362f]">*</span>
        </label>
        <input
          id="lastName"
          autoComplete="family-name"
          placeholder="Last name"
          className={inputCls(!!formState.errors.lastName)}
          {...register("lastName")}
          aria-invalid={!!formState.errors.lastName}
        />
        {err("lastName") && <p className="mt-1.5 text-[12px] font-medium text-[#c2362f]">{err("lastName")}</p>}
      </div>

      <div>
        <label htmlFor="phone" className="mb-1.5 block text-[13px] font-semibold text-[#0f1b3d]">
          Phone number <span className="text-[#c2362f]">*</span>
        </label>
        <Controller
          name="phone"
          control={control}
          render={({ field }) => (
            <PhoneInput
              id="phone"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              hasError={!!formState.errors.phone}
            />
          )}
        />
        {err("phone") && <p className="mt-1.5 text-[12px] font-medium text-[#c2362f]">{err("phone")}</p>}
      </div>

      <div>
        <label htmlFor="city" className="mb-1.5 block text-[13px] font-semibold text-[#0f1b3d]">
          Current city <span className="text-[#c2362f]">*</span>
        </label>
        <input
          id="city"
          autoComplete="address-level2"
          placeholder={cityPlaceholder || "e.g. Hyderabad"}
          className={inputCls(!!formState.errors.city)}
          {...register("city")}
          aria-invalid={!!formState.errors.city}
        />
        {err("city") && <p className="mt-1.5 text-[12px] font-medium text-[#c2362f]">{err("city")}</p>}
      </div>
    </div>
  );
}

export function DetailsStep() {
  const tenant = useTenantCtx();
  const { draft, nextPath } = useApply();
  const me = useMe();
  const navigate = useNavigate();
  const save = useSaveProfile(tenant.slug);
  const [first, ...rest] = (me.data?.displayName ?? "").split(" ");

  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: {
      firstName: draft.profile?.firstName ?? first ?? "",
      lastName: draft.profile?.lastName ?? rest.join(" "),
      phone: draft.profile?.phone ?? "",
      city: draft.profile?.city ?? "",
      experience: draft.profile?.experience ?? undefined,
      noticePeriod: draft.profile?.noticePeriod ?? undefined,
    },
  });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => {
        const cleanProfile = {
          ...v,
          firstName: v.firstName.trim(),
          lastName: v.lastName.trim(),
          city: v.city.trim(),
        };
        const local = localStorage.getItem(`bh_draft_${draft.id}`);
        if (local) {
          try {
            const parsed = JSON.parse(local);
            parsed.profile = cleanProfile;
            localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(parsed));
          } catch {}
        }
        save
          .mutateAsync(cleanProfile)
          .catch(() => {})
          .finally(() => navigate(nextPath("details")));
      })}
    >
      <div className="p-6 sm:p-8">
        <div className="mb-6">
          <h2 className="font-display text-[22px] font-bold text-[#0f1b3d]">Your details</h2>
          <p className="mt-1 text-[14px] text-[#5d6985]">
            Tell us who you are and how the hiring team can reach you.
          </p>
        </div>

        <div className="mb-5">
          <label htmlFor="email" className="mb-1.5 block text-[13px] font-semibold text-[#0f1b3d]">
            Email address
          </label>
          <div className="relative">
            <input
              id="email"
              value={me.data?.email ?? ""}
              readOnly
              className="w-full rounded-[12px] border border-[#d3dae5] bg-[#f6f8fb] px-3.5 py-3 pr-24 text-[14px] text-[#5d6985] outline-none"
            />
            {me.data?.emailVerified && (
              <span className="absolute right-3 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-full bg-[#e6f7f1] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0f7a55]">
                <Check size={12} /> Verified
              </span>
            )}
          </div>
        </div>

        <ProfileFields form={form} />

        <div className="mt-6 flex items-start gap-2.5 rounded-[12px] border border-[#d3e8f2] bg-[#eaf4f9] px-4 py-3 text-[13px] text-[#146592]">
          <Shield size={16} className="mt-0.5 shrink-0" />
          <span>Your contact details are shared only with {tenant.name || "the hiring team"} for this application.</span>
        </div>

        <InlineError error={save.error} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e8ef] bg-[#fbfcfd] px-6 py-4 sm:px-8">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#8b95ad]">
          <Check size={14} className="text-[#0f7a55]" /> Draft saved automatically
        </span>
        <button
          type="submit"
          disabled={save.isPending}
          className="inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#1a77a7] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition hover:bg-[#146592] disabled:bg-[#a9c9da]"
        >
          {save.isPending ? "Saving..." : "Continue to Resume →"}
        </button>
      </div>
    </form>
  );
}
