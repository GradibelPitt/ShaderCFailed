#!/bin/bash
# Shader Compilation Failed in English: the same game, opened with ?lang=en (the game remembers it; Settings can change it any time).
export SCF_Q="?lang=en"
exec bash "$(dirname "$0")/start_game.command"
