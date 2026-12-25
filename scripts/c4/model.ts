/**
 * What the code cannot say about itself: the people, the systems, and what each part is for. The
 * rest of the diagram is read from `src` by generate.ts, which fails when the two disagree.
 */

interface Described {
  name: string;
  description: string;
  /** Design decisions worth knowing, shown next to the diagram. */
  notes?: string[];
}

export interface Target extends Described {
  id: string;
  /** `system` is outside of the application, `store` keeps its data. */
  kind: "system" | "store";
  technology: string;
  /** Found in the names and the texts of the files that use it. */
  usedBy: RegExp;
  /** What the application uses it for. */
  relation: string;
}

export interface Component extends Described {
  id: string;
  /** A file, a folder with all it holds, or, with a final `*`, only the files of a folder. */
  path: string;
}

export const PERSON = {
  id: "listener",
  name: "Listener",
  description: "Someone with a Spotify account who manages their playlists.",
  relation: "Searches for tracks and manages playlists"
};

export const SYSTEM = {
  id: "spotify-clone",
  name: "Spotify Clone",
  description:
    "A simplified Spotify UI to browse, create and edit playlists, and to search for tracks to add to them.",
  notes: [
    "It has no backend: the browser talks to Spotify directly.",
    "It does not play music. A playlist can be opened in Spotify when its tracks are not accessible."
  ]
};

export const APPLICATION = {
  id: "spa",
  name: "Single-page application",
  technology: "TypeScript, React, Redux",
  description:
    "Runs entirely in the browser: pages, business logic, state and communication with Spotify.",
  notes: [
    "Built by Vite into static files.",
    "Dependencies only flow downward: pages use features and the design system, features use services.",
    "The selected playlist, the search and the sorting live in the URL.",
    "Server data and request status live in Redux, and sagas run the side effects.",
    "A component that uses only the types of another one says so in its details: no line is drawn here."
  ]
};

export const TARGETS: Target[] = [
  {
    id: "browser-storage",
    kind: "store",
    name: "Browser storage",
    technology: "localStorage, sessionStorage",
    description: "Keeps the session, a login in progress and the chosen theme between visits.",
    notes: [
      "localStorage: the tokens and their expiry, the PKCE verifier and the theme. Every tab shares them.",
      "sessionStorage: the page to go back to after a login, which each tab has its own of."
    ],
    usedBy: /^(local|session)Storage$/,
    relation: "Keeps the session and the theme"
  },
  {
    id: "spotify-accounts",
    kind: "system",
    name: "Spotify Accounts",
    technology: "OAuth 2.0 with PKCE",
    description: "Logs the user in, then issues and refreshes access tokens.",
    notes: ["accounts.spotify.com"],
    usedBy: /https:\/\/accounts\.spotify\.com/,
    relation: "Logs in and gets tokens"
  },
  {
    id: "spotify-api",
    kind: "system",
    name: "Spotify Web API",
    technology: "REST, JSON",
    description: "Holds the user's profile and playlists, and the catalogue of tracks.",
    notes: ["api.spotify.com/v1"],
    usedBy: /https:\/\/api\.spotify\.com/,
    relation: "Reads and changes playlists, searches tracks"
  }
];

export const COMPONENTS: Component[] = [
  {
    id: "app",
    path: "src/*",
    name: "Entry point",
    description:
      "Creates the store and the router, and shows the pages once the session has started.",
    notes: [
      "The router and the sagas share one browser history, so that a login can restore the page."
    ]
  },
  {
    id: "routes",
    path: "src/routes",
    name: "Pages",
    description: "Orchestrate the features and render them with the design system.",
    notes: [
      "The router validates the search params of each URL. It does not fetch data.",
      "A search takes the place of the page's content, so the selected playlist stays selected."
    ]
  },
  {
    id: "auth",
    path: "src/containers/auth",
    name: "Authentication",
    description: "Logs the user in, keeps the session alive and exposes the current user.",
    notes: [
      "Gives the Spotify client the current token and the means to renew it, so that the client does not depend on Redux.",
      "Follows the tokens that another tab has refreshed.",
      "Sends the user to the login again when Spotify no longer accepts the session."
    ]
  },
  {
    id: "playlists",
    path: "src/containers/playlists",
    name: "Playlists",
    description: "The library and the open playlist: load, create, edit, sort and reorder.",
    notes: [
      "Optimistic: a change waits in a list of pending changes, shown on top of what Spotify has confirmed. Rolling it back is forgetting it.",
      "A change that depends on an earlier one is sent only once Spotify has answered that one.",
      "The tracks of the open playlist load in full, page after page, so that they can be sorted and searched."
    ]
  },
  {
    id: "search",
    path: "src/containers/search",
    name: "Search",
    description: "Finds the tracks that match a query, one page at a time.",
    notes: ["A new query cancels the requests of the previous one."]
  },
  {
    id: "theme",
    path: "src/containers/theme",
    name: "Theme",
    description: "Applies the light, dark or system theme and remembers the choice.",
    notes: [
      "Its state is an attribute of the page, not Redux.",
      "An inline script in index.html applies the saved theme before React loads."
    ]
  },
  {
    id: "store",
    path: "src/store/store.ts",
    name: "Store",
    description: "Combines the state of the features and runs their sagas."
  },
  {
    id: "toolkit",
    path: "src/store/toolkit",
    name: "Store toolkit",
    description: "What features share: typed hooks, page-by-page loading and toasts.",
    notes: ["Toasts go through sonner, and the design system's Toaster shows them."]
  },
  {
    id: "spotify",
    path: "src/services/spotify",
    name: "Spotify client",
    description: "The single typed client of Spotify. Turns its responses into domain models.",
    notes: [
      "A rejected token is renewed once and the request retried. Concurrent requests share one renewal.",
      "Every error becomes a SpotifyError, with a message that can be shown to the user."
    ]
  },
  {
    id: "ui",
    path: "src/ui",
    name: "Design system",
    description:
      "Presentational components and design tokens. Knows nothing about the application.",
    notes: [
      "Atomic design: atoms, molecules and organisms.",
      "Built with Tailwind CSS, and Radix for accessibility."
    ]
  },
  {
    id: "types",
    path: "src/types",
    name: "Domain models",
    description: "The types the whole application works with, instead of Spotify's responses.",
    notes: ["Only its types are used, so no line leads to it among the components."]
  }
];

/** Why a component uses another one. Each import that is not only of types needs its reason. */
export const RELATIONS: Record<string, string> = {
  "app > routes": "Routes to",
  "app > auth": "Starts the session",
  "app > theme": "Themes the toasts",
  "app > store": "Creates",
  "app > ui": "Shows toasts",
  "routes > auth": "Reads the current user",
  "routes > playlists": "Shows and changes playlists",
  "routes > search": "Searches tracks",
  "routes > theme": "Switches the theme",
  "routes > ui": "Renders with",
  "store > auth": "Combines and runs",
  "store > playlists": "Combines and runs",
  "store > search": "Combines and runs",
  "auth > toolkit": "Reads and updates the state",
  "auth > spotify": "Logs in, provides the token",
  "playlists > toolkit": "Loads pages, shows toasts",
  "playlists > spotify": "Reads and changes playlists",
  "search > toolkit": "Loads pages",
  "search > spotify": "Searches tracks"
};

/** How the libraries are called in the diagram. The others go by the name of their package. */
export const LIBRARIES: Record<string, string> = {
  "@reduxjs/toolkit": "Redux Toolkit",
  "@tanstack/react-router": "TanStack Router",
  "@tanstack/react-router-devtools": "TanStack Router Devtools",
  "class-variance-authority": "CVA",
  "lucide-react": "Lucide",
  "radix-ui": "Radix",
  "react-dom": "React DOM",
  "react-redux": "React Redux",
  axios: "Axios",
  react: "React",
  sonner: "Sonner",
  zod: "Zod"
};
