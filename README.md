# Spotify Clone

A minimalist and simplified Spotify clone.

## Features

- Log in with your Spotify account and stay logged in, as your session is refreshed automatically.
- Browse the playlists of your library in the sidebar and select one to see its details and tracks.
- Create a playlist with a name and an optional description.
- Edit the name and description of a playlist you own.
- Search for tracks from any page.
- Add a search result to the selected playlist, if you own it or it is collaborative.
- Remove a track from a playlist you can edit.
- Reorder the tracks of a playlist by drag and drop, keyboard shortcuts or a row menu.
- Sort the tracks of a playlist by title, artist, album or duration, in ascending or descending order.
- Keep your selected playlist, search and sorting across reloads, as they are stored in the URL.
- Load long lists of playlists, tracks and search results progressively.
- See your changes immediately, and have them rolled back with an error message if Spotify rejects them.
- Switch between the light, dark and system themes.
- Use the app with a keyboard or a screen reader, on small and large screens.

## AI notes

This project has been developed with full assistance of AI Claude models. More details in the phases below.

## Phase 1 - setup of the project

Defining the coding guidelines, architecture of the project, tooling, dependencies to use beside the ones required and finally the tiny "software factory" have been defined by myself with assistance of AI to challenge my choices.

I wanted the project to be in a position where I would let an AI model drive the full development cycle of the features without my assistance and also with as much as possible trust on the output.

At the end I only had to invoke 1 custom skill (`/deliver`) with a reference to an issue on GitHub to start the tiny software factory.

## Phase 2 - software factory up and running

GitHub issues were ready, the project was setup, now I only had to start the development cycle by using the custom skill `deliver`.

Each slice of work were implemented, in serial, following the same schema defined by the GitHub issue template and the custom skill `deliver`.

I'm not gonna dive into the details of how the software factory worked, you can learn more about it by looking at the documentation and the skill itself.

At the end of this phase, I had a first version of the product working against the acceptance criterion and definition of done derived by the initial instructions.

## Phase 3 - human verification and adjustments

At this stage, the product was already working perfectly, I wore my QA engineer cap and started to test and verify the product myself, even though I already had a good trust on it thanks to the e2e tests suite.

I had to give a few feedbacks on the design that were not conforming to the wireframe. I also had to give a feedback on the way the sorting parameter in playlists was working. Not major blocking feedbacks.

I did not reviewed each line of code, I instead reviewed the global implementation to make sure it was making sense against the guidelines stated in the project, was implemented in a way I would also do it myself and to gather knowledge if I have to dive deep in the implementation myself.
