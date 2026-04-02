---
name: custom-project-skill
description: A sample custom skill for the mRoute project
category: custom
version: 1.0.0
author: mRoute Team
executionMode: inline
arguments:
  - name: message
    description: Message to display
    type: string
    required: true
  - name: count
    description: Number of times to display
    type: number
    default: 1
allowedTools:
  - Bash
  - readFile
conditions:
  - type: path
    pattern: "**/mRoute/**"
---

# Custom Project Skill

This is an example custom skill that demonstrates the skills system.

## Usage

This skill takes a message and displays it a specified number of times.

## Implementation

When executed, this skill will:
1. Read the provided message argument
2. Loop the specified number of times
3. Output the message each iteration
