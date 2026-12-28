"use client";

import { useCallback, useEffect, useState } from "react";
import { TERMS_AND_CONDITIONS, PRIVACY_POLICY } from "@/lib/termsAndPolicy";

interface Property {
  _id: string;
  title: string;
  description: string;
  address: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
  };
  price: number;
  bedrooms: number;
  bathrooms: number;
  amenities: string[];
  images: string[];
}

const amenitiesOptions = [
  "generator",
  "water supply",
  "wifi",
  "security",
  "laundry",
  "parking",
  "furnished",
];

interface BuyerAccount {
  _id?: string;
  name: string;
  email: string;
  role: "buyer";
}

interface BuyerPreferences {
  maxPrice?: number;
  minBedrooms?: number;
  preferredAmenities?: string[];
  preferredLocation?: string;
}

export default function StudentProfilePage() {
  const [account, setAccount] = useState<BuyerAccount | null>(null);
  const [isCheckingAccount, setIsCheckingAccount] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authPassword, setAuthPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [university, setUniversity] = useState("");
  const [preferredLocation, setPreferredLocation] = useState("");
  const [maxPrice, setMaxPrice] = useState("200000");
  const [minBedrooms, setMinBedrooms] = useState("1");
  const [preferredAmenities, setPreferredAmenities] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recommendedProperties, setRecommendedProperties] = useState<
    Property[]
  >([]);
  const [recommendationMessage, setRecommendationMessage] = useState(
    "Enter your preferences and save to see recommended listings.",
  );
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [agreeToPrivacy, setAgreeToPrivacy] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [activeTab, setActiveTab] = useState<"terms" | "privacy">("terms");

  const toggleAmenity = (amenity: string) => {
    setPreferredAmenities((current) =>
      current.includes(amenity)
        ? current.filter((item) => item !== amenity)
        : [...current, amenity],
    );
  };

  const fetchRecommendations = useCallback(async (savedPreferences?: BuyerPreferences) => {
    const location = savedPreferences?.preferredLocation ?? preferredLocation;
    const budget = savedPreferences?.maxPrice === undefined
      ? maxPrice
      : String(savedPreferences.maxPrice);
    const bedrooms = savedPreferences?.minBedrooms === undefined
      ? minBedrooms
      : String(savedPreferences.minBedrooms);
    const amenities = savedPreferences?.preferredAmenities ?? preferredAmenities;

    if (
      !location &&
      !budget &&
      !bedrooms &&
      amenities.length === 0
    ) {
      return;
    }

    setRecommendationMessage("Loading recommended properties...");

    const params = new URLSearchParams();
    if (location.trim()) params.set("city", location.trim());
    if (budget.trim()) params.set("maxPrice", budget.trim());
    if (bedrooms.trim()) params.set("minBedrooms", bedrooms.trim());
    if (amenities.length > 0)
      params.set("amenities", amenities.join(","));

    try {
      const response = await fetch(`/api/properties?${params.toString()}`);
      const data = await response.json();
      if (data.success) {
        setRecommendedProperties(data.data);
        setRecommendationMessage(
          data.data.length > 0
            ? "Based on your preferences, these properties match best."
            : "No properties match your saved preferences yet.",
        );
      } else {
        setRecommendedProperties([]);
        setRecommendationMessage("Unable to load recommendations right now.");
      }
    } catch (error) {
      console.error("Error loading recommendations:", error);
      setRecommendedProperties([]);
      setRecommendationMessage("Unable to load recommendations right now.");
    }
  }, [maxPrice, minBedrooms, preferredAmenities, preferredLocation]);

  const loadBuyerProfile = useCallback(async (buyerAccount: BuyerAccount) => {
    const response = await fetch("/api/student-profile");
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || "Unable to load buyer profile.");
    }

    const profile = result.data;
    setName(profile.name || buyerAccount.name);
    setEmail(profile.email || buyerAccount.email);
    setPhone(profile.phone || "");
    setUniversity(profile.university || "");
    setPreferredLocation(profile.preferences?.preferredLocation || "");
    setMaxPrice(
      typeof profile.preferences?.maxPrice === "number"
        ? String(profile.preferences.maxPrice)
        : "200000",
    );
    setMinBedrooms(
      typeof profile.preferences?.minBedrooms === "number"
        ? String(profile.preferences.minBedrooms)
        : "1",
    );
    setPreferredAmenities(
      Array.isArray(profile.preferences?.preferredAmenities)
        ? profile.preferences.preferredAmenities
        : [],
    );

    const agreementsResponse = await fetch(
      `/api/agreements?email=${encodeURIComponent(buyerAccount.email)}`,
    );
    if (agreementsResponse.ok) {
      const agreementsResult = await agreementsResponse.json();
      const latestAgreement = agreementsResult.data?.[0];
      if (latestAgreement) {
        setAgreeToTerms(latestAgreement.agreedToTerms === true);
        setAgreeToPrivacy(latestAgreement.agreedToPrivacy === true);
      }
    }

    await fetchRecommendations(profile.preferences);
  }, [fetchRecommendations]);

  useEffect(() => {
    let isCurrent = true;

    async function checkBuyerSession() {
      try {
        const response = await fetch("/api/auth/me");
        if (response.status === 401) return;
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to verify your account.");
        }
        if (result.data.role !== "buyer") {
          setAuthMessage("Sign out of the current account to use a buyer account.");
          return;
        }

        const buyerAccount = result.data as BuyerAccount;
        if (!isCurrent) return;
        setAccount(buyerAccount);
        await loadBuyerProfile(buyerAccount);
      } catch (error) {
        console.error("Error checking buyer session:", error);
        if (isCurrent) {
          setAuthMessage(
            error instanceof Error ? error.message : "Unable to verify account.",
          );
        }
      } finally {
        if (isCurrent) setIsCheckingAccount(false);
      }
    }

    void checkBuyerSession();
    return () => {
      isCurrent = false;
    };
  }, [loadBuyerProfile]);

  const handleAuthentication = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setAuthMessage(null);

    if (authMode === "register" && authPassword !== confirmPassword) {
      setAuthMessage("Passwords do not match.");
      return;
    }

    setIsAuthenticating(true);
    try {
      const response = await fetch(
        authMode === "register" ? "/api/auth/register" : "/api/auth/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(authMode === "register" ? { name: name.trim() } : {}),
            email: email.trim(),
            password: authPassword,
            role: "buyer",
          }),
        },
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(
          result.errors?.join(" ") ||
            result.message ||
            "Unable to authenticate account.",
        );
      }

      const buyerAccount = result.data as BuyerAccount;
      setAccount(buyerAccount);
      setAuthPassword("");
      setConfirmPassword("");
      await loadBuyerProfile(buyerAccount);
    } catch (error) {
      setAuthMessage(
        error instanceof Error ? error.message : "Unable to authenticate account.",
      );
    } finally {
      setIsAuthenticating(false);
      setIsCheckingAccount(false);
    }
  };

  const handleLogout = async () => {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Unable to sign out right now.");
      setAccount(null);
      setName("");
      setEmail("");
      setPhone("");
      setUniversity("");
      setPreferredLocation("");
      setPreferredAmenities([]);
      setAgreeToTerms(false);
      setAgreeToPrivacy(false);
      setRecommendedProperties([]);
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Unable to sign out.",
      );
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!agreeToTerms || !agreeToPrivacy) {
      setStatusMessage(
        "❌ You must agree to our Terms & Conditions and Privacy Policy to continue.",
      );
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(null);

    const payload = {
      name,
      phone,
      university,
      preferences: {
        maxPrice: Number(maxPrice),
        minBedrooms: Number(minBedrooms),
        preferredAmenities,
        preferredLocation,
      },
    };

    try {
      const response = await fetch("/api/student-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to save profile.");
      }

      const agreementResponse = await fetch("/api/agreements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          name,
          userType: "student",
          agreedToTerms: agreeToTerms,
          agreedToPrivacy: agreeToPrivacy,
        }),
      });
      if (!agreementResponse.ok) {
        setStatusMessage(
          "Profile saved, but we couldn't record your agreement. Please try saving again.",
        );
        return;
      }

      setStatusMessage(
        "Profile saved successfully. You can now browse matched property listings.",
      );
      await fetchRecommendations(payload.preferences);
    } catch (error) {
      setStatusMessage(
        "An unexpected error occurred while saving your profile.",
      );
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isCheckingAccount) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-slate-600">Checking your account...</p>
      </main>
    );
  }

  if (!account) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
        <section className="w-full max-w-md space-y-6 rounded-3xl bg-white p-8 shadow-lg">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900">
              {authMode === "register" ? "Create buyer account" : "Buyer sign in"}
            </h1>
            <p className="mt-2 text-slate-600">
              Sign in to manage your profile and saved housing preferences.
            </p>
          </div>

          <form onSubmit={handleAuthentication} className="space-y-4">
            {authMode === "register" && (
              <label className="block">
                <span className="text-sm font-medium text-slate-700">
                  Full name
                </span>
                <input
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3"
                />
              </label>
            )}
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Email</span>
              <input
                required
                autoComplete="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Password
              </span>
              <input
                required
                autoComplete={
                  authMode === "register" ? "new-password" : "current-password"
                }
                type="password"
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3"
              />
            </label>
            {authMode === "register" && (
              <>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    Confirm password
                  </span>
                  <input
                    required
                    autoComplete="new-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3"
                  />
                </label>
                <p className="text-sm text-slate-500">
                  Use at least 10 characters, including uppercase, lowercase,
                  a number, and one of !@#$%^&*.
                </p>
              </>
            )}

            {authMessage && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                {authMessage}
              </p>
            )}
            {statusMessage && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                {statusMessage}
              </p>
            )}
            <button
              type="submit"
              disabled={isAuthenticating}
              className="w-full rounded-2xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {isAuthenticating
                ? "Please wait..."
                : authMode === "register"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setAuthMode(authMode === "login" ? "register" : "login");
              setAuthMessage(null);
            }}
            className="w-full text-center text-sm font-medium text-blue-700 hover:text-blue-800"
          >
            {authMode === "login"
              ? "New here? Create a buyer account"
              : "Already have an account? Sign in"}
          </button>

          {authMessage?.includes("Sign out of the current account") && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full text-center text-sm text-slate-600 underline"
            >
              Sign out of current account
            </button>
          )}
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white p-8 shadow-lg">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900 mb-2">
              Buyer Profile
            </h1>
          <p className="text-slate-600">
            Save your housing preferences and get recommendations from our
            Nigerian property listings.
          </p>
          </div>
          {authMessage && (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {authMessage}
            </p>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Sign out
          </button>
        </div>

        <div className="grid gap-10 lg:grid-cols-[1fr_0.9fr]">
          <form
            onSubmit={handleSubmit}
            className="space-y-8 rounded-3xl bg-white p-8 shadow-lg"
          >
            <section className="space-y-4">
              <h2 className="text-2xl font-semibold text-slate-900">
                Personal details
              </h2>
              <div className="grid gap-6 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    Full name
                  </span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="John Doe"
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    Email address
                  </span>
                  <input
                    value={email}
                    type="email"
                    readOnly
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    Phone number
                  </span>
                  <input
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="0801 234 5678"
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    University
                  </span>
                  <input
                    value={university}
                    onChange={(event) => setUniversity(event.target.value)}
                    placeholder="University of Lagos"
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="text-2xl font-semibold text-slate-900">
                Housing preferences
              </h2>
              <div className="grid gap-6 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    Maximum budget (₦)
                  </span>
                  <input
                    value={maxPrice}
                    onChange={(event) => setMaxPrice(event.target.value)}
                    type="number"
                    min="10000"
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    Minimum bedrooms
                  </span>
                  <input
                    value={minBedrooms}
                    onChange={(event) => setMinBedrooms(event.target.value)}
                    type="number"
                    min="0"
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">
                  Preferred location
                </span>
                <input
                  value={preferredLocation}
                  onChange={(event) => setPreferredLocation(event.target.value)}
                  placeholder="Lagos, Abuja, Ota, Port Harcourt..."
                  className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700">
                    Preferred amenities
                  </span>
                  <span className="text-sm text-slate-400">Choose up to 4</span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {amenitiesOptions.map((amenity) => (
                    <button
                      key={amenity}
                      type="button"
                      onClick={() => toggleAmenity(amenity)}
                      className={`rounded-2xl border px-4 py-3 text-left text-sm transition ${
                        preferredAmenities.includes(amenity)
                          ? "border-blue-600 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                      }`}
                    >
                      {amenity.replace("-", " ")}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <div className="space-y-4 border-t border-slate-200 pt-6">
              <div className="space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreeToTerms}
                    onChange={(e) => setAgreeToTerms(e.target.checked)}
                    className="mt-1 w-5 h-5 rounded border-slate-300 text-blue-600"
                  />
                  <span className="text-sm text-slate-700">
                    I agree to the{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setShowTermsModal(true);
                        setActiveTab("terms");
                      }}
                      className="text-blue-600 underline hover:text-blue-700"
                    >
                      Terms & Conditions
                    </button>
                  </span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreeToPrivacy}
                    onChange={(e) => setAgreeToPrivacy(e.target.checked)}
                    className="mt-1 w-5 h-5 rounded border-slate-300 text-blue-600"
                  />
                  <span className="text-sm text-slate-700">
                    I agree to the{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setShowTermsModal(true);
                        setActiveTab("privacy");
                      }}
                      className="text-blue-600 underline hover:text-blue-700"
                    >
                      Privacy Policy
                    </button>
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !agreeToTerms || !agreeToPrivacy}
                className="inline-flex items-center justify-center rounded-2xl bg-blue-600 px-6 py-3 text-white shadow-lg transition hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? "Saving profile..." : "Save Profile"}
              </button>
              {statusMessage ? (
                <div
                  className={`rounded-2xl border px-4 py-3 ${
                    statusMessage.includes("❌")
                      ? "bg-red-50 border-red-200 text-red-700"
                      : "bg-green-50 border-green-200 text-green-700"
                  }`}
                >
                  {statusMessage}
                </div>
              ) : null}
            </div>

            {(name || email) && (
              <section className="space-y-4 border-t border-slate-200 pt-6">
                <h2 className="text-xl font-semibold text-slate-900">
                  Your Saved Preferences
                </h2>
                <div className="space-y-3 text-slate-700">
                  {name && (
                    <p>
                      <strong>Name:</strong> {name}
                    </p>
                  )}
                  {email && (
                    <p>
                      <strong>Email:</strong> {email}
                    </p>
                  )}
                  {phone && (
                    <p>
                      <strong>Phone:</strong> {phone}
                    </p>
                  )}
                  {university && (
                    <p>
                      <strong>University:</strong> {university}
                    </p>
                  )}
                  {preferredLocation && (
                    <p>
                      <strong>Preferred Location:</strong> {preferredLocation}
                    </p>
                  )}
                  {maxPrice && (
                    <p>
                      <strong>Maximum Budget:</strong> ₦
                      {Number(maxPrice).toLocaleString()}
                    </p>
                  )}
                  {minBedrooms && (
                    <p>
                      <strong>Minimum Bedrooms:</strong> {minBedrooms}
                    </p>
                  )}
                  {preferredAmenities.length > 0 && (
                    <p>
                      <strong>Preferred Amenities:</strong>{" "}
                      {preferredAmenities.join(", ")}
                    </p>
                  )}
                </div>
              </section>
            )}
          </form>

          <aside className="rounded-3xl bg-white p-8 shadow-lg">
            <h2 className="text-2xl font-semibold text-slate-900 mb-4">
              Recommended for you
            </h2>

            {agreeToTerms && agreeToPrivacy ? (
              <>
                <p className="text-slate-600 mb-6">{recommendationMessage}</p>

                {recommendedProperties.length > 0 ? (
                  <div className="space-y-4">
                    {recommendedProperties.map((property) => (
                      <div
                        key={property._id}
                        className="rounded-3xl border border-slate-200 p-5"
                      >
                        <h3 className="text-xl font-semibold text-slate-900 mb-2">
                          {property.title}
                        </h3>
                        <p className="text-slate-600 mb-2 line-clamp-2">
                          {property.description}
                        </p>
                        <p className="text-slate-600 text-sm mb-3">
                          {property.address.city}, {property.address.state}
                        </p>
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-semibold text-blue-600">
                            ₦{property.price.toLocaleString()}
                          </span>
                          <span className="text-sm text-slate-500">
                            {property.bedrooms} bed • {property.bathrooms} bath
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-slate-500 bg-slate-50 rounded-2xl p-4 border border-slate-200">
                ⚠️ Save your profile and agree to the Terms & Conditions and
                Privacy Policy to see recommendations.
              </p>
            )}
          </aside>
        </div>

        {showTermsModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-slate-200">
                <h2 className="text-2xl font-semibold text-slate-900">
                  {activeTab === "terms"
                    ? "Terms & Conditions"
                    : "Privacy Policy"}
                </h2>
                <button
                  onClick={() => setShowTermsModal(false)}
                  className="text-slate-500 hover:text-slate-700 text-2xl"
                >
                  ✕
                </button>
              </div>

              <div className="flex gap-2 p-4 border-b border-slate-200">
                <button
                  onClick={() => setActiveTab("terms")}
                  className={`px-4 py-2 rounded-lg font-medium transition ${
                    activeTab === "terms"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Terms & Conditions
                </button>
                <button
                  onClick={() => setActiveTab("privacy")}
                  className={`px-4 py-2 rounded-lg font-medium transition ${
                    activeTab === "privacy"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Privacy Policy
                </button>
              </div>

              <div className="overflow-y-auto flex-1 p-6">
                <pre className="whitespace-pre-wrap text-sm text-slate-700 font-sans">
                  {activeTab === "terms"
                    ? TERMS_AND_CONDITIONS
                    : PRIVACY_POLICY}
                </pre>
              </div>

              <div className="p-6 border-t border-slate-200 bg-slate-50">
                <button
                  onClick={() => setShowTermsModal(false)}
                  className="w-full bg-blue-600 text-white py-3 rounded-2xl font-medium hover:bg-blue-700 transition"
                >
                  I understand, Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
