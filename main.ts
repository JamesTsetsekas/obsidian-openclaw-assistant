import {
  App,
  Editor,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  MarkdownView,
  requestUrl
} from 'obsidian';

type InsertMode = 'replace-selection' | 'append-below';
type ActionType = 'summarize' | 'extract-tasks' | 'rewrite';

interface OpenClawAssistantSettings {
  endpointUrl: string;
  apiToken: string;
  defaultAction: ActionType;
  insertMode: InsertMode;
  includeFrontmatter: boolean;
}

const DEFAULT_SETTINGS: OpenClawAssistantSettings = {
  endpointUrl: 'http://127.0.0.1:18789/api/agent/turn',
  apiToken: '',
  defaultAction: 'summarize',
  insertMode: 'append-below',
  includeFrontmatter: false
};

export default class OpenClawAssistantPlugin extends Plugin {
  settings: OpenClawAssistantSettings;

  async onload() {
    await this.loadSettings();

    this.addCommand({
      id: 'openclaw-summarize-selection',
      name: 'Summarize selection with OpenClaw',
      editorCallback: async (editor) => this.runAction(editor, 'summarize')
    });

    this.addCommand({
      id: 'openclaw-extract-tasks',
      name: 'Extract tasks from selection with OpenClaw',
      editorCallback: async (editor) => this.runAction(editor, 'extract-tasks')
    });

    this.addCommand({
      id: 'openclaw-rewrite-selection',
      name: 'Rewrite selection with OpenClaw',
      editorCallback: async (editor) => this.runAction(editor, 'rewrite')
    });

    this.addCommand({
      id: 'openclaw-run-default-action',
      name: 'Run default OpenClaw action on selection',
      editorCallback: async (editor) => this.runAction(editor, this.settings.defaultAction)
    });

    this.addRibbonIcon('bot', 'OpenClaw: run default action on current selection', async () => {
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view) {
        new Notice('Open a markdown note first.');
        return;
      }
      await this.runAction(view.editor, this.settings.defaultAction);
    });

    this.addSettingTab(new OpenClawAssistantSettingTab(this.app, this));
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  private buildPrompt(action: ActionType, selectedText: string): string {
    switch (action) {
      case 'summarize':
        return `Summarize the following markdown note selection for a personal knowledge base. Preserve important specifics, names, dates, and decisions. Use concise markdown bullet points.\n\n${selectedText}`;
      case 'extract-tasks':
        return `Extract actionable tasks from the following markdown note selection. Return markdown checklist items only. Preserve relevant dates, owners, and context when present.\n\n${selectedText}`;
      case 'rewrite':
        return `Rewrite the following markdown note selection to improve clarity and structure while preserving meaning and important details. Return markdown only.\n\n${selectedText}`;
      default:
        return selectedText;
    }
  }

  private getSelection(editor: Editor): string {
    const selection = editor.getSelection().trim();
    if (selection) return selection;

    const doc = editor.getValue().trim();
    if (!doc) return '';

    if (!this.settings.includeFrontmatter) return doc;

    return doc;
  }

  async runAction(editor: Editor, action: ActionType) {
    const selectedText = this.getSelection(editor);
    if (!selectedText) {
      new Notice('Select some text first, or add content to the current note.');
      return;
    }

    if (!this.settings.endpointUrl.trim()) {
      new Notice('Set your OpenClaw endpoint URL in plugin settings first.');
      return;
    }

    try {
      new Notice(`OpenClaw: ${action.replace('-', ' ')}...`);
      const result = await this.callEndpoint(action, selectedText);
      this.insertResult(editor, result);
      new Notice('OpenClaw response inserted.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('OpenClaw Assistant error:', error);
      new Notice(`OpenClaw request failed: ${message}`);
    }
  }

  private async callEndpoint(action: ActionType, selectedText: string): Promise<string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (this.settings.apiToken.trim()) {
      headers['Authorization'] = `Bearer ${this.settings.apiToken.trim()}`;
    }

    const response = await requestUrl({
      url: this.settings.endpointUrl,
      method: 'POST',
      headers,
      body: JSON.stringify({
        action,
        prompt: this.buildPrompt(action, selectedText),
        source: 'obsidian-openclaw-assistant'
      })
    });

    const data = response.json;

    if (typeof data === 'string') return data;
    if (data?.output && typeof data.output === 'string') return data.output;
    if (data?.text && typeof data.text === 'string') return data.text;
    if (Array.isArray(data?.messages)) {
      const textParts = data.messages
        .map((message: { content?: string }) => message.content)
        .filter(Boolean);
      if (textParts.length) return textParts.join('\n\n');
    }

    return JSON.stringify(data, null, 2);
  }

  private insertResult(editor: Editor, result: string) {
    const cleaned = result.trim();
    if (!cleaned) return;

    if (this.settings.insertMode === 'replace-selection' && editor.getSelection()) {
      editor.replaceSelection(cleaned);
      return;
    }

    const cursor = editor.getCursor('to');
    const prefix = editor.getSelection() ? '\n\n' : '';
    editor.replaceRange(`${prefix}${cleaned}\n`, cursor);
  }
}

class OpenClawAssistantSettingTab extends PluginSettingTab {
  plugin: OpenClawAssistantPlugin;

  constructor(app: App, plugin: OpenClawAssistantPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'OpenClaw Assistant settings' });

    new Setting(containerEl)
      .setName('Endpoint URL')
      .setDesc('HTTP endpoint that accepts the selected markdown and returns AI output.')
      .addText((text) =>
        text
          .setPlaceholder('http://127.0.0.1:18789/api/agent/turn')
          .setValue(this.plugin.settings.endpointUrl)
          .onChange(async (value) => {
            this.plugin.settings.endpointUrl = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('API token')
      .setDesc('Optional bearer token if your endpoint requires authentication.')
      .addText((text) =>
        text
          .setPlaceholder('Optional')
          .setValue(this.plugin.settings.apiToken)
          .onChange(async (value) => {
            this.plugin.settings.apiToken = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('Default action')
      .setDesc('Used by the ribbon icon and the default command.')
      .addDropdown((dropdown) =>
        dropdown
          .addOption('summarize', 'Summarize')
          .addOption('extract-tasks', 'Extract tasks')
          .addOption('rewrite', 'Rewrite')
          .setValue(this.plugin.settings.defaultAction)
          .onChange(async (value: ActionType) => {
            this.plugin.settings.defaultAction = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('Insert mode')
      .setDesc('Choose whether OpenClaw output replaces the selection or gets inserted below it.')
      .addDropdown((dropdown) =>
        dropdown
          .addOption('append-below', 'Append below selection')
          .addOption('replace-selection', 'Replace selection')
          .setValue(this.plugin.settings.insertMode)
          .onChange(async (value: InsertMode) => {
            this.plugin.settings.insertMode = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('Use full note when no selection exists')
      .setDesc('If enabled, the plugin sends the whole note when nothing is selected.')
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.includeFrontmatter)
          .onChange(async (value) => {
            this.plugin.settings.includeFrontmatter = value;
            await this.plugin.saveSettings();
          })
      );
  }
}
