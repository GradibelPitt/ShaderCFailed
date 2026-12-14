#!/bin/bash
# Shader Compilation Failed in Chinese: the same game, opened with ?lang=zh (the game remembers it; Settings can change it any time).
export SCF_Q="?lang=zh"
exec bash "$(dirname "$0")/start_game.command"
