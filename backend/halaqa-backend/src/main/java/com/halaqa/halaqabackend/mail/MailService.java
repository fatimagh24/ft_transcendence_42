package com.halaqa.halaqabackend.mail;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final JavaMailSender sender;
    private final String from;

    public MailService(JavaMailSender sender, HalaqaProperties properties) {
        this.sender = sender;
        this.from = properties.mailFrom();
    }

    // A mail server hiccup must not fail the request: the user can ask for the code again.
    public void send(String to, String subject, String body) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject(subject);
        message.setText(body);
        try {
            sender.send(message);
        } catch (MailException e) {
            log.warn("Could not send \"{}\" to {}: {}", subject, to, e.getMessage());
        }
    }

    public record Attachment(String name, String contentType, Resource bytes) {
    }

    public void send(String to, String replyTo, String subject, String body, List<Attachment> attachments) {
        try {
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, !attachments.isEmpty(), "UTF-8");
            helper.setFrom(from);
            helper.setTo(to);
            helper.setReplyTo(replyTo);
            helper.setSubject(subject);
            helper.setText(body);
            for (Attachment attachment : attachments) {
                helper.addAttachment(attachment.name(), attachment.bytes(), attachment.contentType());
            }
            sender.send(message);
        } catch (MailException | MessagingException e) {
            log.warn("Could not send \"{}\" to {}: {}", subject, to, e.getMessage());
        }
    }

    public void sendCode(String to, String purpose, String code) {
        send(to, "Your Halaqa code: " + code,
                "Your code to " + purpose + " is " + code + ".\n\nIt expires in 10 minutes. "
                        + "If you did not ask for it, you can ignore this email.");
    }
}
