export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
export JAVA_HOME=$(/usr/libexec/java_home -v 21.0.5)
export PATH=$JAVA_HOME/bin:$PATHexport PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # This loads nvm
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"  # This loads nvm bash_completion

export PATH=~/.local/share/solana/install/active_release/bin:$PATHexport PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

# Added by Windsurf
export PATH="/Users/joshua/.codeium/windsurf/bin:$PATH"
export ANDROID_SDK_ROOT=~/Library/Android/sdk
export PATH=$PATH:$ANDROID_SDK_ROOT/platform-tools
export PATH="/opt/homebrew/opt/llvm/bin:$PATH"
export PATH="$HOME/.local/bin:$PATH"

export OPENROUTER_API_KEY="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"
export ANTHROPIC_BASE_URL="https://openrouter.ai/api"

export ANTHROPIC_AUTH_TOKEN="$OPENROUTER_API_KEY"
export ANTHROPIC_API_KEY="" # Important: Must be explicitly empty
export ANTHROPIC_MODEL="meta-llama/llama-3.3-70b-instruct:free"

