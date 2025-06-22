import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import prisma from './prisma';

/**
 * Retrieve uncategorized notes for a user
 */
export async function getUncategorizedNotes(userId: string) {
  return prisma.note.findMany({
    where: {
      userId: userId,
      categoryId: null
    },
    select: {
      id: true,
      title: true,
      content: true
    }
  });
}

/**
 * Organizes uncategorized notes using AI
 * @param userId User ID who owns the notes
 */
export async function organizeNotesWithAI(userId: string) {
  try {
    // Get all uncategorized notes for the user
    const uncategorizedNotes = await getUncategorizedNotes(userId);
    
    if (uncategorizedNotes.length === 0) {
      return { success: true, message: 'No uncategorized notes found' };
    }
    
    // First get existing categories for this user
    const existingCategories = await prisma.category.findMany({
      where: {
        userId: userId
      },
      select: {
        id: true, 
        name: true,
        description: true
      }
    });

    // Create a default "Uncategorized" category if it doesn't exist
    let uncategorizedCategory = existingCategories.find(c => c.name === "Uncategorized");
    
    if (!uncategorizedCategory) {
      uncategorizedCategory = await prisma.category.create({
        data: {
          name: "Uncategorized",
          description: "Notes that haven't been categorized yet",
          userId: userId
        }
      });
    }

    // Process each note
    for (const note of uncategorizedNotes) {
      try {
        // Use AI to suggest a category for the note
        const prompt = generateCategoryPrompt(note, existingCategories);
        
        // Use Vercel AI SDK to categorize the note
        const { text: result } = await generateText({
          model: openai('gpt-3.5-turbo'),
          messages: [
            {
              role: "system",
              content: "You are an assistant that helps categorize notes."
            },
            {
              role: "user",
              content: prompt
            }
          ],
          temperature: 0.3,
          maxTokens: 150
        });
        
        if (!result) continue;

        // Parse AI response
        let categoryId = uncategorizedCategory.id;
        let categoryName = "";

        try {
          const parsed = JSON.parse(result);
          categoryName = parsed.categoryName;
          
          // Check if category exists or create new one
          let targetCategory = existingCategories.find(c => c.name.toLowerCase() === categoryName.toLowerCase());
          
          if (!targetCategory) {
            targetCategory = await prisma.category.create({
              data: {
                name: categoryName,
                description: parsed.categoryDescription || `Notes about ${categoryName}`,
                userId: userId
              }
            });
            // Add new category to our existing list
            existingCategories.push(targetCategory);
          }
          
          categoryId = targetCategory.id;
        } catch (error) {
          console.error("Failed to parse AI response:", error);
        }
        
        // Update the note with the category
        await prisma.note.update({
          where: {
            id: note.id
          },
          data: {
            categoryId: categoryId
          }
        });
        
      } catch (noteError) {
        console.error(`Failed to process note ${note.id}:`, noteError);
        // Continue with other notes if one fails
      }
    }
    
    return { 
      success: true, 
      message: `Successfully processed ${uncategorizedNotes.length} notes` 
    };
    
  } catch (error) {
    console.error("AI organization error:", error);
    throw error;
  }
}

/**
 * Generates a prompt for the AI to categorize a note
 */
function generateCategoryPrompt(note: any, categories: any[]) {
  const categoryNames = categories.map(c => c.name).join(", ");
  
  return `
Please categorize the following note:

Title: ${note.title}
Content: ${note.content}

${categories.length > 0 ? `Existing categories: ${categoryNames}` : 'No existing categories.'}

Provide a category for this note. You can choose from the existing categories or suggest a new one if none fit.
If suggesting a new category, keep it concise (1-3 words) and general enough to be used for multiple notes.

Respond in JSON format only:
{
  "categoryName": "Category Name",
  "categoryDescription": "Brief description of this category"
}
`;
}
