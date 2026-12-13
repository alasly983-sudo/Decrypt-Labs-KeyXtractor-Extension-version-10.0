let originalVodCommands = [];
let originalLiveCommands = [];

const useShakaCheckbox = document.getElementById("useShakaCheckbox");
useShakaCheckbox.addEventListener('change', buildCommands);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "update_nm3u8dlre_commands") {
        originalVodCommands = message.vodCommands || [];
        originalLiveCommands = message.liveCommands || [];

        buildCommands();
    }
});

function buildCommands() {
    const vodCommandsContainer = document.getElementById("vodCommands");
    const liveCommandsContainer = document.getElementById("liveCommands");

    vodCommandsContainer.innerHTML = '';
    liveCommandsContainer.innerHTML = '';

    function modifyCommand(command) {
        let modifiedCommand = command;
        if (useShakaCheckbox.checked) {
            if (!command.includes('--use-shaka-packager')) {
                modifiedCommand += ' --use-shaka-packager';
            }
        } else {
            modifiedCommand = command.replace(/\s--use-shaka-packager\b/, '');
        }
        return modifiedCommand;
    }

    const createCommandBox = (command) => {
        const commandContainer = document.createElement("div");
        commandContainer.className = "command-container";

        const commandBox = document.createElement("div");
        commandBox.className = "command-box";
        commandBox.textContent = command;
        commandBox.tabIndex = 0;

        const copyButton = document.createElement("button");
        copyButton.className = "copy-button";
        copyButton.title = "Copy";

        copyButton.innerHTML =
            `<svg id="copy-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="icon-sm">
                <path fill-rule="evenodd" clip-rule="evenodd" d="M7 5C7 3.34315 8.34315 2 10 2H19C20.6569 2 22 3.34315 22 5V14C22 15.6569 20.6569 17 19 17H17V19C17 20.6569 15.6569 22 14 22H5C3.34315 22 2 20.6569 2 19V10C2 8.34315 3.34315 7 5 7H7V5ZM9 7H14C15.6569 7 17 8.34315 17 10V15H19C19.5523 15 20 14.5523 20 14V5C20 4.44772 19.5523 4 19 4H10C9.44772 4 9 4.44772 9 5V7ZM5 9C4.44772 9 4 9.44772 4 10V19C4 19.5523 4.44772 20 5 20H14C14.5523 20 15 19.5523 15 19V10C15 9.44772 14.5523 9 14 9H5Z" fill="currentColor"></path>
            </svg>`;

        copyButton.addEventListener('click', () => {
            navigator.clipboard.writeText(command).then(() => {
                copyButton.innerHTML =
                    `<svg id="copied-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                        <path fill-rule="evenodd" clip-rule="evenodd" d="M18.0633 5.67387C18.5196 5.98499 18.6374 6.60712 18.3262 7.06343L10.8262 18.0634C10.6585 18.3095 10.3898 18.4679 10.0934 18.4957C9.79688 18.5235 9.50345 18.4178 9.29289 18.2072L4.79289 13.7072C4.40237 13.3167 4.40237 12.6835 4.79289 12.293C5.18342 11.9025 5.81658 11.9025 6.20711 12.293L9.85368 15.9396L16.6738 5.93676C16.9849 5.48045 17.607 5.36275 18.0633 5.67387Z" fill="currentColor"></path>
                    </svg>`;
                setTimeout(() => {
                    copyButton.innerHTML =
                        `<svg id="copy-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="icon-sm">
                            <path fill-rule="evenodd" clip-rule="evenodd" d="M7 5C7 3.34315 8.34315 2 10 2H19C20.6569 2 22 3.34315 22 5V14C22 15.6569 20.6569 17 19 17H17V19C17 20.6569 15.6569 22 14 22H5C3.34315 22 2 20.6569 2 19V10C2 8.34315 3.34315 7 5 7H7V5ZM9 7H14C15.6569 7 17 8.34315 17 10V15H19C19.5523 15 20 14.5523 20 14V5C20 4.44772 19.5523 4 19 4H10C9.44772 4 9 4.44772 9 5V7ZM5 9C4.44772 9 4 9.44772 4 10V19C4 19.5523 4.44772 20 5 20H14C14.5523 20 15 19.5523 15 19V10C15 9.44772 14.5523 9 14 9H5Z" fill="currentColor"></path>
                        </svg>`;
                }, 2000);
            }).catch((err) => {
            });
        });

        commandBox.appendChild(copyButton);

        commandContainer.appendChild(commandBox);

        commandBox.addEventListener('click', function () {
            const range = document.createRange();
            range.selectNodeContents(commandBox);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        });
        return commandContainer;
    };

    originalVodCommands.forEach(command => {
        let modifiedCommand = modifyCommand(command);
        const commandContainer = createCommandBox(modifiedCommand);
        vodCommandsContainer.appendChild(commandContainer);
    });

    originalLiveCommands.forEach(command => {
        let modifiedCommand = modifyCommand(command);
        const commandContainer = createCommandBox(modifiedCommand);
        liveCommandsContainer.appendChild(commandContainer);
    });
}